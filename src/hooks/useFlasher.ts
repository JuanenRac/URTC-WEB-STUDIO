// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { useRef, useState, useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { FlasherState } from '../types';
import { SerialCanBus } from './useSerialCanBus';
import {
  CAN_ID_ENTER_BOOTLOADER, CAN_ID_START_UPDATE, CAN_ID_HMAC_CHUNK, CAN_ID_DATA,
  CAN_ID_PAGE_ACK, CAN_ID_END_UPDATE, CAN_ID_STATUS,
  CAN_ID_QUERY_ERROR_COUNTERS, CAN_ID_ERROR_COUNTERS_RESPONSE,
  CAN_ID_AUTHORIZE_DOWNGRADE, CAN_ID_READBACK, CAN_ID_READBACK_PAGE_ACK,
  CAN_ID_SLAVE_ENTER_BOOTLOADER, CAN_ID_SLAVE_START_UPDATE, CAN_ID_SLAVE_DIGEST_CHUNK, CAN_ID_SLAVE_RECORD_CHUNK, CAN_ID_BOOTLOADER_SIGNATURE_CHUNK,
  CAN_ID_SLAVE_DATA, CAN_ID_SLAVE_END_UPDATE, CAN_ID_SLAVE_STATUS, CAN_ID_SLAVE_PROGRESS,
  CAN_ID_SLAVE_VERIFY_FAIL_REASON,
  ENTER_BOOTLOADER_MAGIC, AUTHORIZE_DOWNGRADE_MAGIC,
  THIS_HARDWARE_ID, SLAVE_HARDWARE_ID, FLASH_PAGE_SIZE, SLAVE_DATA_PACING_MS,
  APP_MAX_SIZE, SLAVE_APP_MAX_SIZE,
  packUInt32BE, unpackUInt32BE, getCrc32, isLastPartialPage, readbackChunkLength,
  minorField, formatVersion
} from '../lib/flasher';
import { dataChunkData, endUpdateData, hmacChunkData, recordChunkData, RECORD_CHUNK_COUNT, RECORD_SIZE, startUpdateData } from '../lib/flashFrames';
import { imageKeyId, precheckOutcome } from '../lib/signingKeyCheck';
import { compareWithRotation, minutesLeft, queryKeyRotation } from '../lib/keyRotation';
import { queryVersionRule, versionRuleQueryEnabled } from '../lib/versionRule';
import { queryMainVersion, querySlaveVersion, querySlaveApplicationVersion, installedVersion, BoardVersionInfo, SlaveVersionInfo, SlaveAppVersionInfo } from '../lib/boardVersion';
import { judgeSilentUpdate } from '../lib/silentUpdate';
import { CAN_ID_ERASE_FRAM, CAN_ID_FRAM_STATE_RESP, ERASE_FRAM_MAGIC, VERIFY_FAIL_CODES } from '../lib/canIds';

export interface FlashOptions {
  triggerBootloader: boolean;
  eraseFram: boolean;
  allowDowngrade: boolean;
  downgradeOrder?: Uint8Array | null; // the 76-byte signed order found next to the image (<image>.bin.downgrade); sent only when a downgrade is asked for
  downgradeOrderName?: string; // the file the order is expected in, for the message when it is missing
  reportMajor: number;
  reportMinor: number;
  reportPatch?: number; // declared only to a bootloader that announced the patch extension (CANBUS.TXT, FIRMWARE PATCH NUMBER)
  signature: Uint8Array; // HMAC-SHA256 published with the image (bootloaders of the earlier generation) - see lib/firmwareSignature.ts; empty when the image has a record
  record?: Uint8Array | null; // the 76-byte Ed25519 record published next to the image (<image>.imgsig): the bootloader verifies it
  signingKeyId?: string; // the fingerprint of the signing key the manifest declares; compared with the one the bootloader publishes
  refuseKeyMismatch?: boolean; // stop before the transfer when the two differ (off: the difference is only logged)
}

class FlashError extends Error {}

const initialState: FlasherState = {
  mode: 'idle',
  progress: 0,
  statusText: 'Idle',
  firmwareVersion: '0.1.0',
  targetHardwareId: THIS_HARDWARE_ID,
  selectedFile: '',
  hmacVerified: true,
  crcVerified: true,
  log: []
};

export function useFlasher(serialCan: SerialCanBus) {
  const { t } = useTranslation();
  /** The bootloader's reason byte after a failed verification, in the language of the page. */
  const verifyFailText = (code: number | undefined): string => {
    if (code === undefined) return t('flasher.verify_fail_unknown', 'unknown reason');
    return VERIFY_FAIL_CODES.includes(code)
      ? t(`flasher.verify_fail_${code}`)
      : t('flasher.verify_fail_unknown_code', 'unknown reason 0x{{code}}', { code: code.toString(16) });
  };
  const [flasherState, setFlasherState] = useState<FlasherState>(initialState);
  const [errorCounters, setErrorCounters] = useState<{ tec: number; rec: number } | null>(null);
  const stopRequestedRef = useRef(false);
  // One transfer at a time: two sequences would mix their frames on the bus. `reserve` takes the place for the preparation of an
  // update (download, checks, questions), so that a second start is refused from the first click on.
  const runningRef = useRef(false);
  const reservedRef = useRef(false);

  const reserve = useCallback((): boolean => {
    if (reservedRef.current || runningRef.current) return false;
    reservedRef.current = true;
    stopRequestedRef.current = false;
    return true;
  }, []);
  const release = useCallback(() => { reservedRef.current = false; }, []);

  const alone = async <T,>(work: () => Promise<T>): Promise<T> => {
    if (runningRef.current) throw new FlashError(t('flasher.err_update_running', 'An update or a readback is already running.'));
    runningRef.current = true;
    // a cancel pressed while the update was being prepared still counts
    if (!reservedRef.current) stopRequestedRef.current = false;
    try {
      return await work();
    } finally {
      runningRef.current = false;
    }
  };

  // The counters belong to the board that answered them.
  useEffect(() => {
    if (!serialCan.isConnected) setErrorCounters(null);
  }, [serialCan.isConnected]);

  const appendLog = useCallback((line: string) => {
    setFlasherState(prev => ({ ...prev, log: [...prev.log, line] }));
  }, []);

  const checkCancelled = () => {
    if (stopRequestedRef.current) throw new FlashError(t('flasher.err_cancelled', 'Cancelled by user'));
  };

  // crypto.subtle (Web Crypto) only exists in a secure context (HTTPS or
  // localhost) - accessing this page over plain HTTP via a LAN IP address
  // leaves `crypto.subtle` undefined, which previously surfaced as a raw,
  // cryptic "Cannot read properties of undefined (reading 'importKey')"
  // buried in the flasher log. Checked upfront, before any real CAN traffic
  // for this attempt, with a clear, translated, actionable message instead.
  const checkSecureContext = () => {
    if (typeof crypto === 'undefined' || !crypto.subtle) {
      throw new FlashError(t('flasher.err_insecure_context', 'Web Crypto (crypto.subtle) is unavailable, so the image cannot be checked or signed - this page must be served over HTTPS or from localhost. Current origin: {{origin}}', { origin: typeof location !== 'undefined' ? location.origin : 'unknown' }));
    }
  };

  const cancel = useCallback(() => {
    stopRequestedRef.current = true;
  }, []);

  const queryErrorCounters = useCallback(async (): Promise<{ tec: number; rec: number } | null> => {
    if (!serialCan.isConnected) return null;
    const resp = await serialCan.request(CAN_ID_QUERY_ERROR_COUNTERS, [], CAN_ID_ERROR_COUNTERS_RESPONSE, 1500, 'Query CAN error counters (TEC/REC)');
    if (!resp || resp.data.length < 2) {
      setErrorCounters(null);
      return null;
    }
    const counters = { tec: resp.data[0], rec: resp.data[1] };
    setErrorCounters(counters);
    return counters;
  }, [serialCan]);

  // ---- Version queries: 0x7F8 -> 0x7F9/0x7FA/0x7E9 (main board), 0x217 -> 0x217/0x218 (expansion slave) ----
  const queryVersion = useCallback(async (): Promise<BoardVersionInfo | null> => {
    if (!serialCan.isConnected) return null;
    return queryMainVersion(serialCan);
  }, [serialCan]);

  const queryExpansionVersion = useCallback(async (): Promise<SlaveVersionInfo | null> => {
    if (!serialCan.isConnected) return null;
    return querySlaveVersion(serialCan);
  }, [serialCan]);

  // The application of the expansion slave, read through the master: 0x221 for register 0x01 and its 0x222 companion.
  const queryExpansionApplication = useCallback(async (): Promise<SlaveAppVersionInfo | null> => {
    if (!serialCan.isConnected) return null;
    return querySlaveApplicationVersion(serialCan);
  }, [serialCan]);

  // The patch goes to END_UPDATE only towards a bootloader that announced it in its own answer, asked once it is listening.
  const bootloaderAcceptsPatch = async (patch: number | undefined, query: () => Promise<{ acceptsPatchInEndUpdate: boolean } | null>, version: string): Promise<boolean> => {
    if (patch === undefined) return false;
    let accepts = false;
    try {
      accepts = !!(await query())?.acceptsPatchInEndUpdate;
    } catch {
      accepts = false;
    }
    appendLog(accepts
      ? t('flasher.log_patch_declared', 'The bootloader accepts the patch number: declaring version {{version}}.', { version })
      : t('flasher.log_patch_not_declared', 'The bootloader does not announce patch support: declaring the version without the patch.'));
    return accepts;
  };

  // ---- Main board CAN-OTA (0x7F0-0x7F7, 0x7FD) ----
  const flashMain = useCallback((data: Uint8Array, opts: FlashOptions) => alone(async () => {
    checkSecureContext();
    if (data.length === 0) throw new FlashError(t('flasher.err_empty_file', 'Firmware file is empty'));
    if (data.length > APP_MAX_SIZE) throw new FlashError(t('flasher.err_exceeds_app_slot', 'Firmware exceeds the {{max}} byte application slot', { max: APP_MAX_SIZE }));

    const crc32 = getCrc32(data);
    const signature = opts.signature;
    const record = opts.record ?? null;
    if (record !== null && record.length !== RECORD_SIZE) throw new FlashError('The signature record must be 76 bytes');
    const downgradeOrder = opts.allowDowngrade ? opts.downgradeOrder ?? null : null;
    if (downgradeOrder !== null && downgradeOrder.length !== RECORD_SIZE) throw new FlashError('The signed downgrade order must be 76 bytes');
    // A bootloader that verifies the record has no use for an HMAC; an image with neither a record nor an HMAC cannot be sent.
    if (signature.length !== 32 && !(signature.length === 0 && record !== null)) throw new FlashError('HMAC-SHA256 signature must be 32 bytes');

    checkCancelled();
    setFlasherState(prev => ({
      ...prev, mode: 'erasing', progress: 0,
      statusText: t('flasher.status_resetting_mcu', '1/5: Resetting MCU into CAN bootloader...'),
      log: [t('flasher.log_computing_crc', 'Computing the CRC32 of the selected image...')]
    }));

    if (opts.triggerBootloader) {
      // F-RAM is erased by the running application: the bootloader does not know that command, so it goes first.
      if (opts.eraseFram) {
        const fram = await serialCan.request(CAN_ID_ERASE_FRAM, ERASE_FRAM_MAGIC, CAN_ID_FRAM_STATE_RESP, 2000, 'Erase F-RAM before flashing');
        appendLog(fram ? t('flasher.log_fram_erase_confirmed', 'F-RAM erase confirmed.') : t('flasher.log_fram_erase_not_confirmed', 'F-RAM erase not confirmed within 2s (non-fatal, continuing).'));
      }
      // A status left over from an earlier attempt must not be taken for the bootloader that is about to start.
      serialCan.flushFrames(CAN_ID_STATUS);
      await serialCan.sendFrame(CAN_ID_ENTER_BOOTLOADER, ENTER_BOOTLOADER_MAGIC, 'CAN OTA reset command (enter bootloader)');
      await new Promise(r => setTimeout(r, 800));
    }
    checkCancelled();

    const statusFrame = await serialCan.waitForFrame(CAN_ID_STATUS, 5000);
    if (!statusFrame || statusFrame.data[0] !== 0x01) {
      throw new FlashError(t('flasher.err_bootloader_not_responding', 'Bootloader not responding (no LISTENING status)'));
    }

    setFlasherState(prev => ({ ...prev, mode: 'receiving', progress: 5, log: [...prev.log, t('flasher.log_bootloader_listening', 'Bootloader listening. Sending START_UPDATE...')] }));
    checkCancelled();

    // The key the bootloader accepts against the key of the image, before anything is erased: a bootloader that does not publish its fingerprint, or an image whose manifest does not declare one, is never a mismatch.
    const declaredKeyId = imageKeyId(record, opts.signingKeyId);
    if (declaredKeyId) {
      let boardKeyId: string | undefined;
      let boardIsBootloader = false;
      try {
        const info = await queryMainVersion(serialCan);
        boardIsBootloader = info?.responder === 'bootloader';
        boardKeyId = info?.bootKeyId;   // only a bootloader gives one
      } catch {
        boardKeyId = undefined;
      }
      // Off unless controlConfig.json asks for it: how this bootloader reads an image without a patch number. Read only; silence is not reported.
      if (boardIsBootloader && versionRuleQueryEnabled()) {
        try {
          const rule = await queryVersionRule(serialCan);
          if (rule?.mode === 'accept_patchless') {
            appendLog(t('flasher.log_version_rule_accept', 'The bootloader accepts an image without a patch number (stored in the board, counter {{counter}}).', { counter: rule.counter }));
          } else if (rule) {
            appendLog(t('flasher.log_version_rule_strict', 'The bootloader reads an image without a patch number as patch 0.'));
          }
        } catch {
          // an unreadable rule changes nothing in the transfer
        }
      }
      // During a rotation of the signing key the bootloader trusts two keys: both are shown, and the image matches if it names either of them.
      let rotationVerdict = null as ReturnType<typeof compareWithRotation>;
      if (boardIsBootloader) {
        try {
          const rotation = await queryKeyRotation(serialCan);
          if (rotation?.currentRevoked) {
            appendLog(t('flasher.log_key_rotation_revoked', 'The current signing key of the bootloader ({{current}}) is revoked: it accepts no image until its keys are replaced.', { current: rotation.keys[0] ?? '-' }));
          } else if (rotation && rotation.keys.length === 2) {
            appendLog(t('flasher.log_key_rotation_status', 'The bootloader trusts two signing keys: {{current}} (current) and {{previous}} (previous, still valid for {{minutes}} more minutes).',
              { current: rotation.keys[0], previous: rotation.keys[1], minutes: minutesLeft(rotation.secondsLeft) }));
          } else if (rotation && rotation.keys.length === 1) {
            appendLog(t('flasher.log_key_rotation_single', 'The bootloader trusts one signing key: {{current}}.', { current: rotation.keys[0] }));
          }
          rotationVerdict = compareWithRotation(rotation, declaredKeyId);
          if (rotationVerdict?.usesPreviousKey && rotation) {
            appendLog(t('flasher.log_key_rotation_old_key', 'This image is signed with the previous key {{previous}}, which the bootloader stops accepting in {{minutes}} minutes: install it now, and use the new key {{current}} from then on.',
              { previous: rotationVerdict.fingerprint, current: rotation.keys[0], minutes: minutesLeft(rotation.secondsLeft) }));
          }
          if (rotationVerdict) boardKeyId = rotationVerdict.fingerprint;
        } catch {
          rotationVerdict = null;   // a bootloader that predates the rotation says nothing: the key is compared as before
        }
      }
      const keyCheck = rotationVerdict ? rotationVerdict.check : precheckOutcome(boardKeyId, declaredKeyId, boardIsBootloader);
      if (keyCheck === 'no_data') {
        appendLog(t('flasher.log_key_unknown', 'The bootloader does not publish the signing key it accepts: the key is not compared before the transfer.'));
      } else if (keyCheck === 'match') {
        appendLog(t('flasher.log_key_match', 'The board and the image use the same signing key ({{fingerprint}}).', { fingerprint: boardKeyId }));
      } else if (keyCheck === 'mismatch') {
        const params = { board: boardKeyId, image: declaredKeyId };
        if (opts.refuseKeyMismatch) throw new FlashError(t('flasher.err_key_mismatch', 'The board accepts signing key {{board}} but this image is signed with {{image}}: nothing was sent.', params));
        appendLog(t('flasher.log_key_mismatch', 'The board accepts signing key {{board}} but this image is signed with {{image}}: the update would fail at the end. Pick the right image, or tick the option to refuse such an update.', params));
      }
      checkCancelled();
    }

    const sendPatch = await bootloaderAcceptsPatch(
      opts.reportPatch,
      async () => { const info = await queryMainVersion(serialCan); return info?.responder === 'bootloader' ? info : null; },
      formatVersion({ major: opts.reportMajor, minor: opts.reportMinor, patch: opts.reportPatch })
    );
    checkCancelled();

    // A downgrade: which authorisation does this bootloader take? Asked before anything is erased, so that a missing order stops the update at once.
    let wantsSignedOrder = false;
    if (opts.allowDowngrade) {
      try {
        const info = await queryMainVersion(serialCan);
        wantsSignedOrder = info?.responder === 'bootloader' && info.wantsSignedDowngrade === true;
      } catch {
        wantsSignedOrder = false;
      }
      if (wantsSignedOrder && downgradeOrder === null) {
        const name = opts.downgradeOrderName ?? '<image>.bin.downgrade';
        throw new FlashError(t('flasher.err_downgrade_needs_order', 'This bootloader installs an older version only with a signed order: {{name}} is missing. Keep it next to the image, or select it together with the .bin. The update was not started.', { name }));
      }
      checkCancelled();
    }

    let previous: ReturnType<typeof installedVersion> | 'none' | null = null;
    try {
      const info = await queryMainVersion(serialCan);
      if (info?.hardwareId === 0) previous = 'none';
      else if (info?.hardwareId === THIS_HARDWARE_ID) previous = installedVersion(info);
    } catch {
      previous = null;
    }
    checkCancelled();

    serialCan.flushFrames(CAN_ID_STATUS); // only statuses sent after START_UPDATE count
    await serialCan.sendFrame(CAN_ID_START_UPDATE, startUpdateData(data.length, THIS_HARDWARE_ID), 'START_UPDATE (size + HardwareID)');
    // ERASING (0x02) arrives first and RECEIVING (0x03) when the erase is done (up to a couple of seconds later): the first is not a refusal, only 0x03 starts the transfer.
    let receiving = false;
    const startDeadline = Date.now() + 5000;
    while (Date.now() < startDeadline) {
      const status2 = await serialCan.waitForFrame(CAN_ID_STATUS, Math.max(100, startDeadline - Date.now()));
      if (!status2) break;
      if (status2.data[0] === 0x03) { receiving = true; break; }
      if (status2.data[0] === 0x05 || status2.data[0] === 0xFF) break;
    }
    if (!receiving) {
      throw new FlashError(t('flasher.err_bootloader_rejected', 'Bootloader rejected update start (expected RECEIVING status)'));
    }

    if (record !== null) {
      appendLog(t('flasher.log_record_sending', 'Sending the Ed25519 signature record ({{id}}, 11 frames)...', { id: '0x7EC' }));
      for (let i = 0; i < RECORD_CHUNK_COUNT; i++) {
        checkCancelled();
        await serialCan.sendFrame(CAN_ID_BOOTLOADER_SIGNATURE_CHUNK, recordChunkData(record, i), `Signature record ${i + 1}/${RECORD_CHUNK_COUNT}`);
        await new Promise(r => setTimeout(r, 10));
      }
    }
    if (signature.length === 32) {
      appendLog(t('flasher.log_hmac_sending', 'Sending HMAC-SHA256 signature (4 chunks)...'));
      for (let i = 0; i < 4; i++) {
        checkCancelled();
        await serialCan.sendFrame(CAN_ID_HMAC_CHUNK, hmacChunkData(signature, i), `HMAC chunk ${i + 1}/4`);
        await new Promise(r => setTimeout(r, 10));
      }
    }

    setFlasherState(prev => ({ ...prev, progress: 15, statusText: t('flasher.status_signature_accepted', '2/5: Signature sent. Transferring pages...') }));

    let offset = 0;
    let pageIndex = 0;
    const totalPages = Math.ceil(data.length / FLASH_PAGE_SIZE);

    while (offset < data.length) {
      checkCancelled();
      const pageEnd = Math.min(offset + FLASH_PAGE_SIZE, data.length);
      const pageData = data.slice(offset, pageEnd);

      for (let i = 0; i < pageData.length; i += 8) {
        checkCancelled();
        // Built with a plain indexed loop rather than
        // Array.from(pageData.slice(...)) - a 112KB image walks this loop up
        // to ~14000 times, and slice()+Array.from() each allocate a whole
        // extra array per chunk for no benefit over reading bytes directly.
        const chunk = dataChunkData(pageData, i);
        // the last frame of the image keeps its real length (DLC): padding it made the board count bytes that are not in the image
        await serialCan.sendFrame(CAN_ID_DATA, chunk, `Data page ${pageIndex}, offset ${offset + i}`);
        await new Promise(r => setTimeout(r, 2));
      }

      // Page-ACK: never resend page data on a lost ACK (only re-wait), since a
      // duplicate resend could desync the bootloader's own page counter.
      // The last, partial page is acknowledged by the board only when END_UPDATE arrives, so it is not waited for here (it is read after END_UPDATE).
      if (!isLastPartialPage(data.length, pageEnd, FLASH_PAGE_SIZE)) {
        let ack = null;
        for (let attempt = 0; attempt < 3 && !ack; attempt++) {
          if (attempt > 0) await new Promise(r => setTimeout(r, 300 * Math.pow(2, attempt - 1)));
          ack = await serialCan.waitForFrame(CAN_ID_PAGE_ACK, 3000);
        }
        if (!ack || ack.data.length < 4) {
          throw new FlashError(t('flasher.err_page_ack_timeout', 'Timeout waiting for page-ACK on page {{page}}', { page: pageIndex }));
        }
        const ackedPage = unpackUInt32BE(ack.data);
        if (ackedPage !== pageIndex) {
          throw new FlashError(t('flasher.err_page_ack_mismatch', 'Page-ACK mismatch: expected page {{expected}}, board acked page {{actual}}', { expected: pageIndex, actual: ackedPage }));
        }
      }

      offset = pageEnd;
      pageIndex++;
      setFlasherState(prev => ({ ...prev, progress: 15 + Math.floor((pageIndex / totalPages) * 70) }));
    }

    setFlasherState(prev => ({
      ...prev, mode: 'verifying', progress: 85,
      statusText: t('flasher.status_pages_written', '3/5: Pages written. Verifying backup slot...'),
      log: [...prev.log, t('flasher.log_all_pages_written', 'All pages written. Sending END_UPDATE.')]
    }));

    // 0x7FD authorizes an older version for this attempt only, and must arrive before END_UPDATE, where the bootloader judges it. A current bootloader takes the
    // signed order (11 frames of 8 bytes); an earlier one takes the four fixed bytes. Each ignores the other form, so a board that did not say which it is gets both.
    if (opts.allowDowngrade) {
      if (downgradeOrder !== null) {
        appendLog(t('flasher.log_downgrade_order_sending', 'Sending the signed downgrade order ({{id}}, 11 frames)...', { id: '0x7FD' }));
        for (let i = 0; i < RECORD_CHUNK_COUNT; i++) {
          checkCancelled();
          await serialCan.sendFrame(CAN_ID_AUTHORIZE_DOWNGRADE, recordChunkData(downgradeOrder, i), `Signed downgrade order ${i + 1}/${RECORD_CHUNK_COUNT}`);
          await new Promise(r => setTimeout(r, 10));
        }
      }
      if (!wantsSignedOrder) {
        await serialCan.sendFrame(CAN_ID_AUTHORIZE_DOWNGRADE, AUTHORIZE_DOWNGRADE_MAGIC, 'Authorize downgrade (bypass anti-rollback for this attempt)');
      }
    }

    await serialCan.sendFrame(
      CAN_ID_END_UPDATE,
      endUpdateData(crc32, opts.reportMajor, minorField(opts.reportMinor, opts.reportPatch, sendPatch)),
      'END_UPDATE (CRC32 + declared version)'
    );

    setFlasherState(prev => ({ ...prev, mode: 'flashing', progress: 95, statusText: t('flasher.status_copying_backup', '4/5: Copying verified backup into main slot...') }));

    const deadline = Date.now() + 60000;
    let finalStatus: number | null = null;
    let failReason: number | undefined;
    while (Date.now() < deadline) {
      checkCancelled();
      const frame = await serialCan.waitForFrame(CAN_ID_STATUS, 1000);
      if (!frame) continue;
      if (frame.data[0] === 0x04) { finalStatus = 0x04; break; }
      if (frame.data[0] === 0x05) { finalStatus = 0x05; failReason = frame.data.length >= 2 ? frame.data[1] : undefined; break; }
      if (frame.data[0] === 0xFF) { finalStatus = 0xFF; break; }
      appendLog(t('flasher.log_board_status', 'Board status: 0x{{status}}', { status: frame.data[0].toString(16).padStart(2, '0') }));
    }

    if (finalStatus === 0x04) {
      setFlasherState(prev => ({
        ...prev, mode: 'idle', progress: 100,
        statusText: t('flasher.status_ota_complete', '5/5: OTA update complete! Booting v{{version}}', { version: formatVersion({ major: opts.reportMajor, minor: opts.reportMinor, patch: sendPatch ? opts.reportPatch : undefined }) }),
        log: [...prev.log, t('flasher.log_update_success', 'Update SUCCESS.')]
      }));
      return;
    }
    if (finalStatus === 0x05) {
      const reasonText = verifyFailText(failReason);
      throw new FlashError(t('flasher.err_verification_failed', 'Update verification FAILED: {{reason}}', { reason: reasonText }));
    }
    if (finalStatus === 0xFF) {
      throw new FlashError(t('flasher.err_generic_bootloader', 'Bootloader reported a generic error'));
    }

    // No terminal status within the window - the reset transient can eat the
    // final confirmation frame even on a fully successful flash. Re-query.
    appendLog(t('flasher.log_requery', 'No terminal status received - re-querying version to check for a silent success...'));
    const after = await queryMainVersion(serialCan);
    if (!after || after.responder !== 'application') {
      throw new FlashError(t('flasher.err_incomplete_no_answer', 'Update did not complete within 60s and the board is not answering as application'));
    }
    // the application answers even when the image was refused: only its version tells which one is running
    const image = { major: opts.reportMajor, minor: opts.reportMinor, patch: opts.reportPatch };
    const actual = installedVersion(after);
    const outcome = judgeSilentUpdate(previous, image, actual);
    if (outcome === 'not_installed') {
      throw new FlashError(t('flasher.err_version_mismatch', 'The board answers as application with version {{actual}}, not {{expected}}: the update was not installed.', { actual: formatVersion(actual), expected: formatVersion(image) }));
    }
    if (outcome === 'unknown') {
      setFlasherState(prev => ({ ...prev, mode: 'idle', progress: 95, statusText: t('flasher.status_outcome_unknown', 'Cannot tell whether the update was installed.'), log: [...prev.log, t('flasher.log_outcome_unknown', 'No final confirmation was received. The board answers as application with version {{version}}, which does not tell whether the new image is the one running: flash again if in doubt.', { version: formatVersion(actual) })] }));
      return;
    }
    setFlasherState(prev => ({ ...prev, mode: 'idle', progress: 100, statusText: t('flasher.status_likely_succeeded', 'Update likely succeeded (board answers as application).'), log: [...prev.log, t('flasher.log_recovered', 'Recovered from a lost confirmation frame.')] }));
  }), [serialCan, appendLog]);

  // ---- Expansion slave OTA, relayed through the main board's I2C bridge (0x210-0x219) ----
  const flashSlave = useCallback((data: Uint8Array, opts: { triggerBootloader: boolean; reportMajor: number; reportMinor: number; reportPatch?: number; record: Uint8Array }) => alone(async () => {
    checkSecureContext();
    if (data.length === 0) throw new FlashError(t('flasher.err_empty_file', 'Firmware file is empty'));
    if (data.length > SLAVE_APP_MAX_SIZE) throw new FlashError(t('flasher.err_exceeds_slave_slot', 'Firmware exceeds the {{max}} byte slave application slot', { max: SLAVE_APP_MAX_SIZE }));

    const crc32 = getCrc32(data);
    // The slave bootloader holds no key: the 0x212 frames carry the plain SHA-256 of the image, and the main board verifies the Ed25519 record (0x21A) before it
    // confirms the image to the slave.
    const record = opts.record;
    if (record.length !== RECORD_SIZE) throw new FlashError('The signature record must be 76 bytes');
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data.slice().buffer as ArrayBuffer));
    checkCancelled();

    setFlasherState(prev => ({ ...prev, mode: 'erasing', progress: 0, statusText: t('flasher.status_entering_slave_bootloader', '1/5: Entering slave bootloader (relayed via I2C)...'), log: [t('flasher.log_computing_crc', 'Computing the CRC32 of the selected image...')] }));

    if (opts.triggerBootloader) {
      await serialCan.sendFrame(CAN_ID_SLAVE_ENTER_BOOTLOADER, ENTER_BOOTLOADER_MAGIC, 'Slave: enter bootloader (relayed)');
      await new Promise(r => setTimeout(r, 800));
    }
    checkCancelled();

    const sendPatch = await bootloaderAcceptsPatch(
      opts.reportPatch,
      () => querySlaveVersion(serialCan),
      formatVersion({ major: opts.reportMajor, minor: opts.reportMinor, patch: opts.reportPatch })
    );
    checkCancelled();

    await serialCan.sendFrame(CAN_ID_SLAVE_START_UPDATE, startUpdateData(data.length, SLAVE_HARDWARE_ID), 'Slave START_UPDATE (size + HardwareID)');

    const startDeadline = Date.now() + 5000;
    let receiving = false;
    while (Date.now() < startDeadline) {
      const resp = await serialCan.request(CAN_ID_SLAVE_STATUS, [], CAN_ID_SLAVE_STATUS, 300, 'Slave: query status');
      if (resp && resp.data[0] === 0x03) { receiving = true; break; }
      if (resp && resp.data[0] === 0xFF) throw new FlashError(t('flasher.err_slave_rejected', 'Slave bootloader rejected update start'));
      await new Promise(r => setTimeout(r, 200));
    }
    if (!receiving) throw new FlashError(t('flasher.err_slave_timeout_receiving', 'Timeout waiting for slave bootloader to report RECEIVING'));

    appendLog(t('flasher.log_digest_sending', 'Sending the SHA-256 of the image ({{id}}, 4 frames)...', { id: '0x212' }));
    for (let i = 0; i < 4; i++) {
      checkCancelled();
      await serialCan.sendFrame(CAN_ID_SLAVE_DIGEST_CHUNK, hmacChunkData(digest, i), `Slave SHA-256 chunk ${i + 1}/4`);
      await new Promise(r => setTimeout(r, 10));
    }
    appendLog(t('flasher.log_record_sending', 'Sending the Ed25519 signature record ({{id}}, 11 frames)...', { id: '0x21A' }));
    for (let i = 0; i < RECORD_CHUNK_COUNT; i++) {
      checkCancelled();
      await serialCan.sendFrame(CAN_ID_SLAVE_RECORD_CHUNK, recordChunkData(record, i), `Slave signature record ${i + 1}/${RECORD_CHUNK_COUNT}`);
      await new Promise(r => setTimeout(r, 10));
    }

    setFlasherState(prev => ({ ...prev, progress: 15, statusText: t('flasher.status_slave_transferring', '2/5: Signature sent. Transferring data (no page-ACK on this path)...') }));

    let offset = 0;
    let sinceLastPoll = 0;
    while (offset < data.length) {
      checkCancelled();
      // Same plain-loop construction as flashMain's page loop above, for the
      // same reason (avoids an extra slice()+Array.from() allocation per
      // 8-byte chunk over a potentially 54KB image).
      const end = Math.min(offset + 8, data.length);
      const chunk: number[] = [];
      for (let j = offset; j < end; j++) chunk.push(data[j]);
      while (chunk.length < 8) chunk.push(0);
      await serialCan.sendFrame(CAN_ID_SLAVE_DATA, chunk, `Slave data, offset ${offset}`);
      await new Promise(r => setTimeout(r, SLAVE_DATA_PACING_MS));
      offset += 8;
      sinceLastPoll += 8;
      if (sinceLastPoll >= FLASH_PAGE_SIZE || offset >= data.length) {
        sinceLastPoll = 0;
        setFlasherState(prev => ({ ...prev, progress: 15 + Math.floor((Math.min(offset, data.length) / data.length) * 70) }));
      }
    }

    setFlasherState(prev => ({ ...prev, mode: 'verifying', progress: 85, statusText: t('flasher.status_slave_verifying', '3/5: Transfer complete. Verifying...'), log: [...prev.log, t('flasher.log_slave_all_data_sent', 'All data sent. Sending END_UPDATE.')] }));

    await serialCan.sendFrame(CAN_ID_SLAVE_END_UPDATE, endUpdateData(crc32, opts.reportMajor, minorField(opts.reportMinor, opts.reportPatch, sendPatch)), 'Slave END_UPDATE (CRC32 + declared version)');

    setFlasherState(prev => ({ ...prev, mode: 'flashing', progress: 95, statusText: t('flasher.status_copying_backup', '4/5: Copying verified backup into main slot...') }));

    const endDeadline = Date.now() + 60000;
    let finalStatus: number | null = null;
    while (Date.now() < endDeadline) {
      checkCancelled();
      const resp = await serialCan.request(CAN_ID_SLAVE_STATUS, [], CAN_ID_SLAVE_STATUS, 300, 'Slave: poll status');
      if (resp) {
        if (resp.data[0] === 0x04) { finalStatus = 0x04; break; }
        if (resp.data[0] === 0x05) { finalStatus = 0x05; break; }
        if (resp.data[0] === 0xFF) { finalStatus = 0xFF; break; }
      }
      const prog = await serialCan.request(CAN_ID_SLAVE_PROGRESS, [], CAN_ID_SLAVE_PROGRESS, 300, 'Slave: poll progress');
      if (prog && prog.data[0] !== 0xFF) {
        setFlasherState(prev => ({ ...prev, progress: 70 + Math.floor(prog.data[0] * 0.3) }));
      }
      await new Promise(r => setTimeout(r, 300));
    }

    if (finalStatus === 0x04) {
      setFlasherState(prev => ({ ...prev, mode: 'idle', progress: 100, statusText: t('flasher.status_slave_complete', '5/5: Slave OTA update complete! v{{version}}', { version: formatVersion({ major: opts.reportMajor, minor: opts.reportMinor, patch: sendPatch ? opts.reportPatch : undefined }) }), log: [...prev.log, t('flasher.log_slave_success', 'Slave update SUCCESS.')] }));
      return;
    }
    if (finalStatus === 0x05) {
      const reasonFrame = await serialCan.request(CAN_ID_SLAVE_VERIFY_FAIL_REASON, [], CAN_ID_SLAVE_VERIFY_FAIL_REASON, 1000, 'Slave: query verify-fail reason');
      const reason = verifyFailText(reasonFrame ? reasonFrame.data[0] : undefined);
      throw new FlashError(t('flasher.err_slave_verification_failed', 'Slave update verification FAILED: {{reason}}', { reason }));
    }
    if (finalStatus === 0xFF) throw new FlashError(t('flasher.err_slave_generic', 'Slave bootloader reported a generic error'));
    throw new FlashError(t('flasher.err_slave_incomplete', 'Slave update did not complete within 60s'));
  }), [serialCan, appendLog]);

  // ---- Backup / readback the main slot's current contents over CAN (0x7FE/0x7FF) ----
  const readBack = useCallback((onProgress?: (pct: number) => void): Promise<Uint8Array> => alone(async () => {
    const sizeFrame = await serialCan.request(CAN_ID_READBACK, [], CAN_ID_READBACK, 5000, 'Start flash readback');
    if (!sizeFrame || sizeFrame.dlc !== 4) throw new FlashError(t('flasher.err_readback_no_size', 'No readback size reply - bootloader may not implement 0x7FE, or nothing valid is installed'));
    const totalSize = unpackUInt32BE(sizeFrame.data);
    if (totalSize === 0) throw new FlashError(t('flasher.err_readback_no_firmware', 'Bootloader reports no valid firmware currently installed'));

    const buffer = new Uint8Array(totalSize);
    let received = 0;
    let pageIndex = 0;
    const overallDeadline = Date.now() + 180000;

    while (received < totalSize) {
      checkCancelled();
      if (Date.now() > overallDeadline) throw new FlashError(t('flasher.err_readback_timeout_overall', 'Readback timed out (180s overall limit)'));
      const chunk = await serialCan.waitForFrame(CAN_ID_READBACK, 5000);
      const n = chunk ? readbackChunkLength(chunk.dlc, totalSize - received) : 0;
      if (!chunk || n === 0) throw new FlashError(t('flasher.err_readback_timeout_offset', 'Timeout waiting for readback data at offset {{offset}}', { offset: received }));
      buffer.set(chunk.data.slice(0, n), received);
      received += n;
      onProgress?.(Math.floor((received / totalSize) * 100));

      const isPageBoundary = received % FLASH_PAGE_SIZE === 0;
      if (isPageBoundary || received >= totalSize) {
        await serialCan.sendFrame(CAN_ID_READBACK_PAGE_ACK, packUInt32BE(pageIndex), `Readback page-ACK ${pageIndex}`);
        pageIndex++;
      }
    }

    return buffer;
  }), [serialCan]);

  return { flasherState, setFlasherState, appendLog, cancel, reserve, release, queryVersion, queryExpansionVersion, queryExpansionApplication, queryErrorCounters, errorCounters, flashMain, flashSlave, readBack };
}
