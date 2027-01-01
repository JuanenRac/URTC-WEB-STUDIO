// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import React, { useState, useEffect } from 'react';
import { BUNDLED_FIRMWARE } from '../lib/bundledFirmware';
import { isFlashableFirmwareName, resolveVersion } from '../lib/firmwareImage';
import { RemoteFirmware, listAllReleaseFirmware, GithubReleaseError, compareBundledApplications } from '../lib/githubRelease';
import { useTranslation } from 'react-i18next';
import { useConfirmAction } from '../hooks/useConfirmAction';
import { THIS_HARDWARE_ID, SLAVE_HARDWARE_ID, compareVersions, formatVersion } from '../lib/flasher';
import { installedVersion } from '../lib/boardVersion';
import { HeaderPolicy, DEFAULT_HEADER_POLICY, parseHeaderPolicy } from '../lib/imageHeader';
import { parseSerialNumber } from '../lib/boardConfig';
import { FlasherState, CanFrame } from '../types';
import { RefreshCw, ShieldCheck, Cpu, CheckCircle2, AlertOctagon, Terminal, DownloadCloud, XCircle, Fingerprint } from 'lucide-react';
import { TOOL_PROFILES } from '../data/toolsData';
import { BoardVersionInfo, SlaveVersionInfo, SlaveAppVersionInfo } from '../App';
import { slaveAppVersionText } from '../lib/boardVersion';
import {
  CAN_ID_EXPANSION_TYPE_RESP, CAN_ID_MLX_VARIANT_RESP, CAN_ID_SET_FREE_TOOL,
  CAN_ID_FREE_TOOL_CONFIG_RESP, CAN_ID_PERIPHERAL_INFO_RESP, CAN_ID_SET_DEVICE_SERIAL, EXPANSION_BOARD_TYPES, MLX_SENSOR_VARIANTS
} from '../lib/canIds';

interface FlasherStudioProps {
  onStartCanOta: (
    target: 'main' | 'slave',
    firmwareFile: string,
    fileObj: File | null | undefined,
    remote: RemoteFirmware | undefined,
    opts: { triggerBootloader: boolean; eraseFram: boolean; allowDowngrade: boolean; refuseKeyMismatch?: boolean; imageHeaderPolicy?: HeaderPolicy },
    manifestFile?: File | null,
    recordFile?: File | null,
    orderFile?: File | null
  ) => void;
  onStartSwdFlash: (firmwareFile: string, fileObj?: File | null, bootloaderFile?: string, bootloaderObj?: File | null) => void;
  onReadback: () => void;
  onCancel: () => void;
  flasherState: FlasherState;
  /** An update is being prepared (download, checks, questions): nothing else may start. */
  preparing?: boolean;
  isConnected: boolean;
  boardVersion: BoardVersionInfo | null;
  onQueryVersion: () => void;
  slaveVersion: SlaveVersionInfo | null;
  onQuerySlaveVersion: () => void | Promise<void>;
  slaveAppVersion: SlaveAppVersionInfo | null;
  onQuerySlaveApp: () => void | Promise<void>;
  errorCounters: { tec: number; rec: number } | null;
  onQueryErrorCounters: () => void;
  onSendFrame?: (id: number, data: number[], description?: string) => Promise<void>;
  onWaitForFrame?: (id: number, timeoutMs?: number) => Promise<CanFrame | null>;
  onRequest?: (id: number, data: number[], respId: number, timeoutMs?: number, description?: string) => Promise<CanFrame | null>;
  /** Refuse an image of the bundle or of a GitHub release that has no verified release signature (off by default). */
  requireSignature?: boolean;
  onRequireSignatureChange?: (value: boolean) => void;
  /** Let an image of the bundle or of a GitHub release without a verified release signature go on after an explicit confirmation (off by default: it is refused). */
  allowUnsigned?: boolean;
  onAllowUnsignedChange?: (value: boolean) => void;
}

// Generated from the URTC release assets by scripts/sync-firmware.mjs: the same files,
// byte for byte, that the URTC release publishes - each with its .sha256 and
// .manifest.json sidecars, so they flash with the published signature.

const LOCAL_FIRMWARE_FILES = [
  { name: BUNDLED_FIRMWARE.mainApplication, label: `${BUNDLED_FIRMWARE.mainApplication} (main application)` },
  { name: BUNDLED_FIRMWARE.slaveApplication, label: `${BUNDLED_FIRMWARE.slaveApplication} (expansion slave application)` },
];
const LOCAL_BOOTLOADER_FILES = [
  { name: BUNDLED_FIRMWARE.mainBootloader, label: `${BUNDLED_FIRMWARE.mainBootloader} (main board)` },
  { name: BUNDLED_FIRMWARE.slaveBootloader, label: `${BUNDLED_FIRMWARE.slaveBootloader} (expansion slave)` },
];

export const FlasherStudio: React.FC<FlasherStudioProps> = ({
  onStartCanOta,
  onStartSwdFlash,
  onReadback,
  onCancel,
  flasherState,
  preparing,
  isConnected,
  boardVersion,
  onQueryVersion,
  slaveVersion,
  onQuerySlaveVersion,
  slaveAppVersion,
  onQuerySlaveApp,
  errorCounters,
  onQueryErrorCounters,
  onSendFrame,
  onRequest,
  requireSignature,
  onRequireSignatureChange,
  allowUnsigned,
  onAllowUnsignedChange
}) => {
  const { t } = useTranslation();
  const confirm = useConfirmAction();
  const [serialError, setSerialError] = useState('');
  const [flashTarget, setFlashTarget] = useState<'main' | 'slave'>('main');
  const [selectedFirmware, setSelectedFirmware] = useState<string>(BUNDLED_FIRMWARE.mainApplication);
  const [runAppTrigger, setRunAppTrigger] = useState<boolean>(true);
  const [eraseFram, setEraseFram] = useState<boolean>(false);
  const [allowDowngrade, setAllowDowngrade] = useState<boolean>(false);
  const [refuseKeyMismatch, setRefuseKeyMismatch] = useState<boolean>(false);
  // What to do with an image that has no header inside it (accept, warn = the default, require); remembered in this browser only.
  const [imageHeaderPolicy, setImageHeaderPolicy] = useState<HeaderPolicy>(() => {
    try { return parseHeaderPolicy(window.localStorage.getItem('urtc.imageHeaderPolicy')); } catch { return DEFAULT_HEADER_POLICY; }
  });
  const chooseImageHeaderPolicy = (value: string) => {
    const next = parseHeaderPolicy(value);
    setImageHeaderPolicy(next);
    try { window.localStorage.setItem('urtc.imageHeaderPolicy', next); } catch { /* the choice just is not remembered */ }
  };
  const [activeFlasherTab, setActiveFlasherTab] = useState<'can-ota' | 'swd' | 'config'>('can-ota');
  const [customFile, setCustomFile] = useState<File | null>(null);
  // The <image>.manifest.json picked together with a browsed image: a page cannot read a file next to it, so it is picked with it.
  const [customManifest, setCustomManifest] = useState<File | null>(null);
  const [customRecord, setCustomRecord] = useState<File | null>(null);   // the <image>.imgsig picked together with a browsed image
  const [customOrder, setCustomOrder] = useState<File | null>(null);   // the <image>.bin.downgrade (or <image>.downgrade) picked together with a browsed image

  // GitHub Firmware State
  const [githubFirmwares, setGithubFirmwares] = useState<RemoteFirmware[]>([]);
  const [isFetchingGithub, setIsFetchingGithub] = useState(false);
  const [githubError, setGithubError] = useState('');

  // The firmware binaries are assets of the newest GitHub release of JuanenRac/URTC (not files in git).
  const fetchGithubFirmwares = async () => {
    setIsFetchingGithub(true);
    setGithubError('');
    try {
      setGithubFirmwares(await listAllReleaseFirmware(fetch));
    } catch (e: any) {
      setGithubFirmwares([]);
      const code = e instanceof GithubReleaseError ? e.code : 'network';
      setGithubError(code === 'rate_limit'
        ? t('flasher.error_github_rate_limit', 'GitHub request limit reached: try again later, or use the bundled image or a file from disk.')
        : code === 'no_release' || code === 'no_images'
          ? t('flasher.error_github_no_release', 'The newest GitHub release has no firmware image.')
          : t('flasher.error_fetch_github', 'Failed to fetch from GitHub'));
    } finally {
      setIsFetchingGithub(false);
    }
  };

  useEffect(() => {
    fetchGithubFirmwares();
  }, []);

  useEffect(() => {
    // Slave-only checkboxes/target constraints, mirroring the Python flasher:
    // allow-downgrade and F-RAM erase have no slave equivalent, and the slave's
    // own default file differs from the main board's.
    if (flashTarget === 'slave') {
      setAllowDowngrade(false);
      setEraseFram(false);
      if (!customFile) setSelectedFirmware(BUNDLED_FIRMWARE.slaveApplication);
    } else if (!customFile) {
      setSelectedFirmware(BUNDLED_FIRMWARE.mainApplication);
    }
  }, [flashTarget]);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // SWD State
  const [swdTool, setSwdTool] = useState<string>('STM32CubeProgrammer');
  const [swdBootloader, setSwdBootloader] = useState<string>(BUNDLED_FIRMWARE.mainBootloader);
  const [swdApp, setSwdApp] = useState<string>(BUNDLED_FIRMWARE.mainApplication);
  const [swdBackup, setSwdBackup] = useState<boolean>(false);
  const [swdDryRun, setSwdDryRun] = useState<boolean>(true);

  const [swdBootloaderFile, setSwdBootloaderFile] = useState<File | null>(null);
  const [swdAppFile, setSwdAppFile] = useState<File | null>(null);

  const swdBootloaderInputRef = React.useRef<HTMLInputElement>(null);
  const swdAppInputRef = React.useRef<HTMLInputElement>(null);

  // Peripheral config tab state
  const [serialNumber, setSerialNumber] = useState<string>('0');
  const [selectedFreeTool, setSelectedFreeTool] = useState<string>('0');
  const [expansionType, setExpansionType] = useState<number | null>(null);
  const [mlxVariant, setMlxVariant] = useState<number | null>(null);
  const [peripheralInfo, setPeripheralInfo] = useState<{ type: number; serial: number } | null>(null);
  const [freeToolConfig, setFreeToolConfig] = useState<number | null>(null);

  const queryAndSet = async (
    id: number,
    timeoutMs: number,
    apply: (data: number[]) => void,
    label: string
  ) => {
    if (!onRequest) return;
    const resp = await onRequest(id, [], id, timeoutMs, `Query ${label}`);
    if (resp) apply(resp.data);
  };

  const [slaveQueried, setSlaveQueried] = useState(false);

  // The version of the selected image (from its file name; the manifest, when present, is read at flash time) against what the board reported.
  const imageVersion = resolveVersion(null, selectedFirmware);
  const installedForTarget = flashTarget === 'slave'
    ? (slaveVersion && slaveVersion.hardwareId === SLAVE_HARDWARE_ID ? installedVersion(slaveVersion) : null)
    : (boardVersion && boardVersion.hardwareId === THIS_HARDWARE_ID ? installedVersion(boardVersion) : null);
  const versionOrder = imageVersion && installedForTarget ? compareVersions(installedForTarget, imageVersion) : null;

  const busy = preparing === true || flasherState.mode !== 'idle';

  // What was read from a board is forgotten with it.
  useEffect(() => {
    if (isConnected) return;
    setExpansionType(null);
    setMlxVariant(null);
    setPeripheralInfo(null);
    setFreeToolConfig(null);
    setSlaveQueried(false);
  }, [isConnected]);
  const isBootloaderMode = boardVersion?.responder === 'bootloader';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">

      {/* Left Column: Flash Memory Map & OTA / SWD Controls */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-amber-400" />
                {t('flasher.title', 'URTC Flasher Studio (CAN OTA)')}
              </h2>
              <p className="text-xs text-slate-400">
                {t('flasher.subtitle', 'Golden-Image A/B Backup Slot Architecture • Ed25519-Signed OTA Updates')}
              </p>
            </div>
          </div>

          {/* Real board version panel */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 space-y-2 mb-5">
            <div className="flex items-center justify-between">
              <div className="font-bold text-amber-400 flex items-center gap-1.5">
                <Fingerprint className="w-4 h-4 text-amber-400" />
                {t('flasher.board_version_title', 'Connected Board (queried live via CAN 0x7F8/0x7F9/0x7FA)')}
              </div>
              <button
                onClick={onQueryVersion}
                disabled={!isConnected}
                className="px-2.5 py-1 rounded border text-[11px] font-semibold bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700 disabled:opacity-40 transition"
              >
                {t('flasher.query_version', 'Query Version')}
              </button>
            </div>
            {!isConnected && (
              <div className="text-[11px] text-slate-500">{t('flasher.connect_prompt', 'Connect the USB-CAN adapter (top header) to query the real board.')}</div>
            )}
            {isConnected && !boardVersion && (
              <div className="text-[11px] text-slate-500">{t('flasher.no_version_yet', 'No version reported yet - click "Query Version".')}</div>
            )}
            {boardVersion && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
                <div className="p-2 rounded bg-slate-900 border border-slate-800">
                  <div className="text-slate-500">{t('flasher.responder_label', 'Responder')}</div>
                  <div className="text-slate-200 font-semibold">{boardVersion.responder}</div>
                </div>
                <div className="p-2 rounded bg-slate-900 border border-slate-800">
                  <div className="text-slate-500">{t('flasher.hardware_id_label', 'HardwareID')}</div>
                  <div className={`font-semibold ${boardVersion.hardwareId === THIS_HARDWARE_ID ? 'text-emerald-400' : boardVersion.hardwareId === SLAVE_HARDWARE_ID ? 'text-amber-400' : 'text-red-400'}`}>
                    0x{boardVersion.hardwareId.toString(16).toUpperCase().padStart(8, '0')}
                  </div>
                  {boardVersion.hardwareId === SLAVE_HARDWARE_ID && (
                    <div className="text-[10px] text-amber-400/90 mt-0.5">{t('flasher.hardware_id_is_slave', 'This is the expansion slave, not the main board.')}</div>
                  )}
                </div>
                <div className="p-2 rounded bg-slate-900 border border-slate-800">
                  <div className="text-slate-500">{t('flasher.app_version_label', 'App Version')}</div>
                  <div className="text-slate-200 font-semibold">
                    {boardVersion.hardwareId === 0 ? t('flasher.none_installed', 'none installed') : formatVersion(installedVersion(boardVersion))}
                  </div>
                  {boardVersion.hardwareId !== 0 && boardVersion.appPatch === undefined && (
                    <div className="text-[10px] text-slate-500 mt-0.5">{t('flasher.patch_not_reported', 'patch number not reported by this firmware')}</div>
                  )}
                </div>
                <div className="p-2 rounded bg-slate-900 border border-slate-800">
                  <div className="text-slate-500">{t('flasher.bootloader_version_label', 'Bootloader Version')}</div>
                  <div className="text-slate-200 font-semibold">
                    {boardVersion.bootMajor !== undefined ? `${boardVersion.bootMajor}.${boardVersion.bootMinor}.${boardVersion.bootPatch}` : t('flasher.na_app_running', 'n/a (app running)')}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-1 border-t border-slate-800/60">
              <span className="text-[11px] text-slate-400">{t('flasher.slave_app_label', 'Expansion slave application (0x221/0x222)')}</span>
              <div className="flex items-center gap-2">
                {slaveAppVersion && (
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded border bg-slate-900 text-slate-200 border-slate-700" title={t('flasher.slave_app_minor_hint', 'The minor number is not in the answer of the master, so it shows as ?')}>
                    {t('flasher.slave_app_value', 'v{{version}} / HW {{hw}}', { version: slaveAppVersionText(slaveAppVersion), hw: slaveAppVersion.hardwareId })}
                  </span>
                )}
                <button
                  onClick={() => { void onQuerySlaveApp(); }}
                  disabled={!isConnected}
                  className="px-2.5 py-1 rounded border text-[11px] font-semibold bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700 disabled:opacity-40 transition"
                >
                  {t('flasher.query', 'Query')}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-slate-800/60">
              <span className="text-[11px] text-slate-400">{t('flasher.error_counters_label', 'CAN error counters (TEC/REC, 0x7FB/0x7FC)')}</span>
              <div className="flex items-center gap-2">
                {errorCounters && (
                  <span className={`font-mono text-[11px] px-2 py-0.5 rounded border ${
                    errorCounters.tec >= 128 || errorCounters.rec >= 128 ? 'bg-red-500/10 text-red-400 border-red-500/30' :
                    (errorCounters.tec > 0 || errorCounters.rec > 0) ? 'bg-amber-500/10 text-amber-400 border-amber-500/30' :
                    'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                  }`}>TEC={errorCounters.tec} REC={errorCounters.rec}</span>
                )}
                <button
                  onClick={onQueryErrorCounters}
                  disabled={!isConnected}
                  className="px-2.5 py-1 rounded border text-[11px] font-semibold bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700 disabled:opacity-40 transition"
                >
                  {t('flasher.query', 'Query')}
                </button>
              </div>
            </div>
          </div>

          {/* Flash Memory Architecture Visualizer */}
          <div className="mb-6 space-y-2">
            <div className="text-xs font-mono text-slate-400 flex items-center justify-between">
              <span>{flashTarget === 'main' ? t('flasher.flash_map_main', 'STM32F303CC FLASH MEMORY MAP (256 KB)') : t('flasher.flash_map_slave', 'STM32F303CB FLASH MEMORY MAP (128 KB)')}</span>
              <span>0x08000000 - {flashTarget === 'main' ? '0x08040000' : '0x08020000'}</span>
            </div>

            {flashTarget === 'main' ? (
              <div className="grid grid-cols-12 gap-1 text-[10px] font-mono text-center">
                <div className="col-span-2 p-2 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300">
                  <div className="font-bold">{t('flasher.seg_bootloader', 'BOOTLOADER')}</div><div>30 KB</div><div className="text-[9px] text-amber-400/80 mt-1">0x08000000</div>
                </div>
                <div className="col-span-1 p-2 rounded bg-slate-800 border border-slate-700 text-slate-300">
                  <div className="font-bold">{t('flasher.seg_meta', 'META')}</div><div>2 KB</div><div className="text-[9px] text-slate-500 mt-1">0x08007800</div>
                </div>
                <div className="col-span-4 p-2 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300">
                  <div className="font-bold">{t('flasher.seg_main_slot', 'MAIN SLOT (ACTIVE)')}</div><div>112 KB</div><div className="text-[9px] text-emerald-400/80 mt-1">0x08008000</div>
                </div>
                <div className="col-span-5 p-2 rounded bg-cyan-500/20 border border-cyan-500/40 text-cyan-300">
                  <div className="font-bold">{t('flasher.seg_backup_slot', 'BACKUP STAGING SLOT')}</div><div>112 KB</div><div className="text-[9px] text-cyan-400/80 mt-1">0x08024000</div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-12 gap-1 text-[10px] font-mono text-center">
                <div className="col-span-3 p-2 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300">
                  <div className="font-bold">{t('flasher.seg_bootloader', 'BOOTLOADER')}</div><div>18 KB</div><div className="text-[9px] text-amber-400/80 mt-1">0x08000000</div>
                </div>
                <div className="col-span-4 p-2 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300">
                  <div className="font-bold">{t('flasher.seg_main_slot', 'MAIN SLOT (ACTIVE)')}</div><div>54 KB</div><div className="text-[9px] text-emerald-400/80 mt-1">0x08005000</div>
                </div>
                <div className="col-span-5 p-2 rounded bg-cyan-500/20 border border-cyan-500/40 text-cyan-300">
                  <div className="font-bold">{t('flasher.seg_backup_slot', 'BACKUP STAGING SLOT')}</div><div>54 KB</div><div className="text-[9px] text-cyan-400/80 mt-1">~0x08013000</div>
                </div>
              </div>
            )}
          </div>

          {/* Firmware Selection & Actions */}
          <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-4">

            <div className="flex gap-2 border-b border-slate-800/60 pb-2 mb-3">
              <button onClick={() => setActiveFlasherTab('can-ota')} className={`px-3 py-1.5 text-xs font-semibold rounded border transition ${activeFlasherTab === 'can-ota' ? 'bg-slate-800 text-slate-200 border-slate-700' : 'bg-transparent text-slate-500 hover:text-slate-300 border-transparent hover:border-slate-800'}`}>{t('flasher.tab_can_ota', 'CAN-OTA Programming')}</button>
              <button onClick={() => setActiveFlasherTab('swd')} className={`px-3 py-1.5 text-xs font-semibold rounded border transition ${activeFlasherTab === 'swd' ? 'bg-slate-800 text-slate-200 border-slate-700' : 'bg-transparent text-slate-500 hover:text-slate-300 border-transparent hover:border-slate-800'}`}>{t('flasher.tab_swd', 'SWD/JTAG (desktop only)')}</button>
              <button onClick={() => setActiveFlasherTab('config')} className={`px-3 py-1.5 text-xs font-semibold rounded border transition ${activeFlasherTab === 'config' ? 'bg-slate-800 text-slate-200 border-slate-700' : 'bg-transparent text-slate-500 hover:text-slate-300 border-transparent hover:border-slate-800'}`}>{t('flasher.tab_config', 'Board Config')}</button>
            </div>

            {activeFlasherTab === 'can-ota' && (
              <>
                <div className="flex gap-2">
                  <label className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-xs font-semibold transition"
                    style={{ borderColor: flashTarget === 'main' ? '#f59e0b66' : '#1e293b', color: flashTarget === 'main' ? '#fbbf24' : '#94a3b8', background: flashTarget === 'main' ? '#f59e0b1a' : 'transparent' }}>
                    <input type="radio" checked={flashTarget === 'main'} onChange={() => setFlashTarget('main')} className="accent-amber-500" />
                    {t('flasher.target_main', 'This board (main, direct CAN-OTA)')}
                  </label>
                  <label className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-xs font-semibold transition"
                    style={{ borderColor: flashTarget === 'slave' ? '#f59e0b66' : '#1e293b', color: flashTarget === 'slave' ? '#fbbf24' : '#94a3b8', background: flashTarget === 'slave' ? '#f59e0b1a' : 'transparent' }}>
                    <input type="radio" checked={flashTarget === 'slave'} onChange={() => setFlashTarget('slave')} className="accent-amber-500" />
                    {t('flasher.target_slave', 'Expansion slave (relayed via I2C, 0x210-0x219)')}
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">{t('flasher.select_firmware_label', 'Select Firmware Image (.bin):')}</label>
                  <div className="flex gap-2 items-center">
                    <select
                      value={selectedFirmware}
                      onChange={(e) => { setSelectedFirmware(e.target.value); setCustomFile(null); setCustomManifest(null); setCustomRecord(null); }}
                      className="flex-1 px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-amber-300 focus:outline-none focus:border-amber-500"
                    >
                      <optgroup label={t('flasher.optgroup_local', 'Local (public/firmware/)')}>
                        {LOCAL_FIRMWARE_FILES.filter(f => flashTarget === 'slave' ? f.name.includes('SLAVE') : !f.name.includes('SLAVE')).map(f => (
                          <option key={f.name} value={f.name}>{f.label}</option>
                        ))}
                      </optgroup>
                      {githubFirmwares.length > 0 && (
                        <optgroup label={t('flasher.optgroup_github', 'GitHub Repository (JuanenRac/URTC)')}>
                          {githubFirmwares.filter(fw => isFlashableFirmwareName(fw.name, flashTarget)).map(fw => (
                            <option key={fw.name} value={fw.name}>{fw.name} ({Math.round(fw.size / 1024)}KB)</option>
                          ))}
                        </optgroup>
                      )}
                      {customFile && <option value={customFile.name}>{customFile.name} {t('flasher.option_browsed', '(browsed)')}</option>}
                    </select>
                    <input type="file" accept=".bin,.json,.imgsig,.downgrade" multiple ref={fileInputRef} className="hidden"
                      onChange={(e) => {
                        const picked = Array.from(e.target.files ?? []);
                        const image = picked.find(f => f.name.toLowerCase().endsWith('.bin'));
                        if (image) {
                          setCustomFile(image);
                          setCustomManifest(picked.find(f => f.name === `${image.name}.manifest.json`) ?? null);
                          setCustomRecord(picked.find(f => f.name === `${image.name}.imgsig`) ?? null);
                          setCustomOrder(picked.find(f => f.name === `${image.name}.downgrade` || f.name === `${image.name.slice(0, -4)}.downgrade`) ?? null);
                          setSelectedFirmware(image.name);
                        }
                        e.target.value = '';
                      }} />
                    <button onClick={() => fileInputRef.current?.click()} className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs text-slate-300 transition whitespace-nowrap">{t('flasher.browse', 'Browse...')}</button>
                  </div>
                  {imageVersion && (
                    <div className="text-[10px] text-slate-400 mt-1 font-mono">
                      {t('flasher.image_version', 'Image version: {{version}}', { version: formatVersion(imageVersion) })}
                      {versionOrder !== null && installedForTarget && imageVersion && (
                        <span className={versionOrder < 0 ? 'text-amber-400' : 'text-slate-400'}>
                          {' - '}
                          {t(versionOrder < 0 ? 'flasher.log_image_older' : versionOrder === 0 ? 'flasher.log_image_same' : 'flasher.log_image_newer', { installed: formatVersion(installedForTarget), image: formatVersion(imageVersion) })}
                        </span>
                      )}
                    </div>
                  )}
                  {flashTarget === 'slave' && (
                    <div className="flex items-center gap-2 mt-1.5 text-[11px] text-slate-400">
                      <button
                        onClick={async () => { await onQuerySlaveVersion(); setSlaveQueried(true); }}
                        disabled={!isConnected || busy}
                        className="px-2.5 py-1 rounded border text-[11px] font-semibold bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700 disabled:opacity-40 transition"
                      >
                        {t('flasher.query_slave_version', 'Query slave version (0x217/0x218)')}
                      </button>
                      {slaveVersion ? (
                        <span className="font-mono">
                          {t('flasher.slave_version_line', 'Slave: application {{app}}, bootloader {{boot}}', {
                            app: formatVersion(installedVersion(slaveVersion)),
                            boot: slaveVersion.bootMajor === undefined ? '?' : slaveVersion.bootMinor === undefined ? String(slaveVersion.bootMajor) : formatVersion({ major: slaveVersion.bootMajor, minor: slaveVersion.bootMinor, patch: slaveVersion.bootPatch }),
                          })}
                        </span>
                      ) : slaveQueried ? <span>{t('flasher.slave_no_answer', 'The slave did not answer.')}</span> : null}
                    </div>
                  )}
                  {customFile && (
                    <div className="text-[10px] text-slate-400 mt-1">
                      {customManifest
                        ? t('flasher.browsed_manifest_found', 'Manifest selected: {{name}}', { name: customManifest.name })
                        : t('flasher.browsed_manifest_hint', 'To use the published signature, select the .bin together with its .bin.manifest.json (Ctrl-click).')}
                      {' '}
                      {customRecord
                        ? t('flasher.browsed_record_found', 'Signature record selected: {{name}}', { name: customRecord.name })
                        : t('flasher.browsed_record_hint', 'To flash with its signature record, select the .bin together with its .bin.imgsig (Ctrl-click).')}
                      {customOrder && ` ${t('flasher.browsed_order_found', 'Signed downgrade order selected: {{name}}', { name: customOrder.name })}`}
                    </div>
                  )}
                  {githubError && <div className="text-[10px] text-red-400 mt-1">{t('flasher.github_listing_error', 'GitHub listing:')} {githubError}</div>}
                  {compareBundledApplications(BUNDLED_FIRMWARE, githubFirmwares).map(c => (
                    <div key={c.board} className="text-[10px] text-amber-400 mt-1">
                      {c.state === 'older'
                        ? t('flasher.bundled_older', 'The bundled {{board}} application is {{local}}; the newest GitHub release has {{latest}}.', { board: t(c.board === 'main' ? 'flasher.alert_target_main' : 'flasher.alert_target_slave', c.board), local: c.local, latest: c.latest })
                        : t('flasher.bundled_newer', 'The bundled {{board}} application is {{local}}, newer than the newest GitHub release ({{latest}}): it is not a published version.', { board: t(c.board === 'main' ? 'flasher.alert_target_main' : 'flasher.alert_target_slave', c.board), local: c.local, latest: c.latest })}
                    </div>
                  ))}
                </div>

                <div className="space-y-3 pt-2 pb-2">
                  <div className="flex flex-col gap-2 bg-slate-900 p-3 rounded-lg border border-slate-800">
                    <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
                      <input type="checkbox" checked={runAppTrigger} onChange={(e) => setRunAppTrigger(e.target.checked)} className="mt-0.5 accent-amber-500 rounded bg-slate-900 border-slate-700" />
                      <div>
                        <span className="font-semibold block text-slate-200">{t('flasher.trigger_label', 'Board is currently running the application (send enter-bootloader trigger first)')}</span>
                        <span className="text-[10px] text-slate-500 block leading-tight mt-0.5">{t('flasher.trigger_sub', 'Uncheck if the board is already sitting in its bootloader.')}</span>
                      </div>
                    </label>

                    <label className={`flex items-start gap-2 text-xs cursor-pointer ${flashTarget === 'slave' ? 'opacity-40 pointer-events-none' : 'text-slate-300'}`}>
                      <input type="checkbox" checked={eraseFram} disabled={flashTarget === 'slave'} onChange={(e) => setEraseFram(e.target.checked)} className="mt-0.5 accent-amber-500 rounded bg-slate-900 border-slate-700" />
                      <div>
                        <span className="font-semibold block text-slate-200">{t('flasher.erase_label', 'Also erase the persistence F-RAM before flashing')}</span>
                        <span className="text-[10px] text-slate-500 block leading-tight mt-0.5">{t('flasher.erase_sub', 'Main board only (no F-RAM on the expansion slave). Only takes effect while the trigger above also runs (F-RAM erase requires the application still running).')}</span>
                      </div>
                    </label>

                    {onRequireSignatureChange && (
                      <label className="flex items-start gap-2 text-xs cursor-pointer text-slate-300">
                        <input type="checkbox" data-testid="require-signature" checked={requireSignature === true} onChange={(e) => onRequireSignatureChange(e.target.checked)} className="mt-0.5 accent-amber-500 rounded bg-slate-900 border-slate-700" />
                        <div>
                          <span className="font-semibold block text-slate-200">{t('flasher.require_signature_label', 'Require a verified release signature')}</span>
                          <span className="text-[10px] text-slate-500 block leading-tight mt-0.5">{t('flasher.require_signature_sub', 'Off by default. When on, an image of the bundle or of a GitHub release without a verified release signature is refused and nothing is sent to the board. A file from disk is not affected.')}</span>
                        </div>
                      </label>
                    )}

                    {onAllowUnsignedChange && (
                      <label className="flex items-start gap-2 text-xs cursor-pointer text-slate-300">
                        <input type="checkbox" data-testid="allow-unsigned" checked={allowUnsigned === true} onChange={(e) => onAllowUnsignedChange(e.target.checked)} className="mt-0.5 accent-amber-500 rounded bg-slate-900 border-slate-700" />
                        <div>
                          <span className="font-semibold block text-slate-200">{t('flasher.allow_unsigned_label', 'Allow an image without a release signature, after confirming')}</span>
                          <span className="text-[10px] text-slate-500 block leading-tight mt-0.5">{t('flasher.allow_unsigned_sub', 'Off by default: an image of the bundle or of a GitHub release without a verified release signature is refused. When on, a window names the file and its sha256 and asks for an explicit yes, and the decision is written to the log. A file from disk is not affected.')}</span>
                        </div>
                      </label>
                    )}

                    <label className={`flex items-start gap-2 text-xs cursor-pointer ${flashTarget === 'slave' ? 'opacity-40 pointer-events-none' : 'text-slate-300'}`}>
                      <input type="checkbox" checked={allowDowngrade} disabled={flashTarget === 'slave'} onChange={(e) => setAllowDowngrade(e.target.checked)} className="mt-0.5 accent-amber-500 rounded bg-slate-900 border-slate-700" />
                      <div>
                        <span className="font-semibold block text-slate-200">{t('flasher.downgrade_label', 'Allow downgrade (bypass anti-rollback, CAN 0x7FD)')}</span>
                        <span className="text-[10px] text-slate-500 block leading-tight mt-0.5">{t('flasher.downgrade_sub', 'Main board only. One-shot per attempt - only lifts the version-ordering check, the full image still transfers and is verified normally. A current bootloader also needs the signed order of that image (<image>.bin.downgrade).')}</span>
                      </div>
                    </label>

                    <label className={`flex items-start gap-2 text-xs cursor-pointer ${flashTarget === 'slave' ? 'opacity-40 pointer-events-none' : 'text-slate-300'}`}>
                      <input type="checkbox" checked={refuseKeyMismatch} disabled={flashTarget === 'slave'} onChange={(e) => setRefuseKeyMismatch(e.target.checked)} className="mt-0.5 accent-amber-500 rounded bg-slate-900 border-slate-700" />
                      <div>
                        <span className="font-semibold block text-slate-200">{t('flasher.refuse_key_label', 'Refuse the update when the signing key does not match')}</span>
                        <span className="text-[10px] text-slate-500 block leading-tight mt-0.5">{t('flasher.refuse_key_sub', 'Main board only. A bootloader that publishes the fingerprint of its signing key is compared with the key of the image before anything is sent; off, a difference is only logged. A bootloader or a manifest without the fingerprint is never a mismatch.')}</span>
                      </div>
                    </label>

                    <label className="flex items-start gap-2 text-xs text-slate-300">
                      <div className="flex-1">
                        <span className="font-semibold block text-slate-200">{t('flasher.image_header_policy_label', 'Image header')}</span>
                        <span className="text-[10px] text-slate-500 block leading-tight mt-0.5 mb-1">{t('flasher.image_header_policy_hint', 'What to do with an image that has no header inside it. A header that is there is always checked, and a bad one is always refused.')}</span>
                        <select value={imageHeaderPolicy} onChange={(e) => chooseImageHeaderPolicy(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200">
                          <option value="accept">{t('flasher.image_header_policy_accept', 'Accept')}</option>
                          <option value="warn">{t('flasher.image_header_policy_warn', 'Accept with a warning')}</option>
                          <option value="require">{t('flasher.image_header_policy_require', 'Require a header')}</option>
                        </select>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => {
                      if (allowDowngrade && !window.confirm(t('flasher.alert_downgrade_confirm', 'You are about to authorize a firmware DOWNGRADE, bypassing the bootloader\'s anti-rollback protection. Continue?'))) return;
                      if (!window.confirm(t('flasher.alert_flash_confirm', 'Flash "{{firmware}}" to the {{target}} now?', { firmware: selectedFirmware, target: flashTarget === 'slave' ? t('flasher.alert_target_slave', 'expansion slave') : t('flasher.alert_target_main', 'main board') }))) return;
                      onStartCanOta(flashTarget, selectedFirmware, customFile, githubFirmwares.find(f => f.name === selectedFirmware), { triggerBootloader: runAppTrigger, eraseFram, allowDowngrade, refuseKeyMismatch, imageHeaderPolicy }, customFile ? customManifest : null, customFile ? customRecord : null, customFile ? customOrder : null);
                    }}
                    disabled={busy || !isConnected}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition shadow-md shadow-amber-500/10 flex items-center justify-center gap-2"
                  >
                    <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                    <span>{t('flasher.start_button', 'START CAN-OTA UPDATE ({{target}})', { target: flashTarget === 'slave' ? t('flasher.target_slave_short', 'slave') : t('flasher.target_main_short', 'main') })}</span>
                  </button>
                  {busy && (
                    <button onClick={onCancel} className="px-4 py-2.5 rounded-lg bg-red-950/60 hover:bg-red-900/60 text-red-400 border border-red-800/80 font-semibold text-xs transition flex items-center gap-2">
                      <XCircle className="w-4 h-4" /> {t('flasher.cancel_button', 'Cancel')}
                    </button>
                  )}
                </div>

                {busy && (
                  <div className="text-[11px] text-amber-400/80 flex items-center gap-1.5" data-testid="keep-visible">
                    <AlertOctagon className="w-3.5 h-3.5 shrink-0" /> {t('flasher.keep_visible', 'Keep this tab visible and the computer awake while the transfer runs. Closing or reloading the page asks for confirmation.')}
                  </div>
                )}

                {flashTarget === 'main' && (
                  <button
                    onClick={onReadback}
                    disabled={busy || !isConnected}
                    className="w-full py-2 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-semibold text-xs border border-slate-700 transition flex items-center justify-center gap-2"
                    title={t('flasher.backup_button_title', "Reads the main slot's current contents back over CAN before you overwrite it (bootloader must already be running)")}
                  >
                    <DownloadCloud className="w-4 h-4 text-cyan-400" />
                    <span>{t('flasher.backup_button', 'Backup Firmware (CAN readback, 0x7FE/0x7FF)')}</span>
                  </button>
                )}
                {!isConnected && (
                  <div className="text-[11px] text-amber-400/80 flex items-center gap-1.5">
                    <AlertOctagon className="w-3.5 h-3.5" /> {t('flasher.connect_warning', 'Connect the USB-CAN adapter to enable flashing.')}
                  </div>
                )}
              </>
            )}

            {activeFlasherTab === 'swd' && (
              <div className="space-y-4">
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] leading-relaxed">
                  {t('flasher.swd_notice', "A browser has no API to drive an SWD/JTAG probe (Web Serial only talks to serial-framed devices like a USB-CAN adapter, not a debug probe's own protocol). This tab exists to explain the exact commands the desktop URTC Flasher tool runs locally via STM32CubeProgrammer/pyOCD - it will not execute anything from here.")}
                </div>
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-300">{t('flasher.swd_bootloader_label', 'Bootloader File (.bin):')}</label>
                  <select value={swdBootloader} onChange={(e) => { setSwdBootloader(e.target.value); setSwdBootloaderFile(null); }} className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-amber-300">
                    {LOCAL_BOOTLOADER_FILES.map(f => <option key={f.name} value={f.name}>{f.label}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-300">{t('flasher.swd_app_label', 'Application File (.bin):')}</label>
                  <select value={swdApp} onChange={(e) => { setSwdApp(e.target.value); setSwdAppFile(null); }} className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-amber-300">
                    {LOCAL_FIRMWARE_FILES.map(f => <option key={f.name} value={f.name}>{f.label}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-400">{t('flasher.swd_tool_label', 'Tool:')}</label>
                    <select value={swdTool} onChange={(e) => setSwdTool(e.target.value)} className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs font-mono text-slate-300">
                      <option value="STM32CubeProgrammer">STM32CubeProgrammer</option>
                      <option value="pyOCD">pyOCD</option>
                    </select>
                  </div>
                </div>
                <div className="flex flex-col gap-2 pt-1 pb-1">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input type="checkbox" checked={swdBackup} onChange={(e) => setSwdBackup(e.target.checked)} className="accent-amber-500" /> {t('flasher.swd_backup_label', 'Backup existing flash contents before programming')}
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input type="checkbox" checked={swdDryRun} onChange={(e) => setSwdDryRun(e.target.checked)} className="accent-amber-500" /> {t('flasher.swd_dryrun_label', 'Dry run (print the commands, execute nothing)')}
                  </label>
                </div>
                <button
                  onClick={() => onStartSwdFlash(swdApp, swdAppFile, swdBootloader, swdBootloaderFile)}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition flex items-center justify-center gap-2"
                >
                  <Cpu className="w-4 h-4 text-cyan-400" />
                  <span>{t('flasher.swd_show_command', 'Show equivalent desktop command')}</span>
                </button>
              </div>
            )}

            {activeFlasherTab === 'config' && (
              <div className="space-y-4">
                <div className="bg-slate-900 border border-slate-800 p-4 rounded-lg">
                  <h3 className="text-sm font-semibold text-slate-200 mb-2">{t('flasher.config_expansion_title', 'Expansion Board Type (0x1A0/0x1A1)')}</h3>
                  <div className="flex items-end gap-3">
                    <button onClick={() => queryAndSet(CAN_ID_EXPANSION_TYPE_RESP, 1500, (d) => setExpansionType(d[0]), 'expansion board type')} disabled={!isConnected} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 rounded-lg text-xs text-slate-200 transition">{t('flasher.query', 'Query')}</button>
                    <span className="text-xs text-slate-300 font-mono">{expansionType !== null ? EXPANSION_BOARD_TYPES[expansionType] ?? `unknown (${expansionType})` : '—'}</span>
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-4 rounded-lg">
                  <h3 className="text-sm font-semibold text-slate-200 mb-2">{t('flasher.config_mlx_title', 'MLX9064x Sensor Variant (0x1A6/0x1A7)')}</h3>
                  <div className="flex items-end gap-3">
                    <button onClick={() => queryAndSet(CAN_ID_MLX_VARIANT_RESP, 1500, (d) => setMlxVariant(d[0]), 'MLX sensor variant')} disabled={!isConnected} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 rounded-lg text-xs text-slate-200 transition">{t('flasher.query', 'Query')}</button>
                    <span className="text-xs text-slate-300 font-mono">{mlxVariant !== null ? MLX_SENSOR_VARIANTS[mlxVariant] ?? `unknown (${mlxVariant})` : '—'}</span>
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-4 rounded-lg">
                  <h3 className="text-sm font-semibold text-slate-200 mb-2">{t('flasher.config_freetool_title', 'Free Tool Configuration (ID pins 11111)')}</h3>
                  <p className="text-[10px] text-slate-400 mb-3 leading-relaxed">{t('flasher.config_freetool_sub', 'Only takes effect on a board with all 5 ID jumpers installed. Saved to non-volatile memory.')}</p>
                  <div className="flex gap-2 mb-2">
                    <select value={selectedFreeTool} onChange={(e) => setSelectedFreeTool(e.target.value)} className="flex-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs font-mono text-slate-300">
                      <option value="0">{t('flasher.config_freetool_none', '[0] None installed')}</option>
                      {TOOL_PROFILES.map(tool => <option key={tool.id} value={tool.id + 1}>{tool.id} - {tool.name}</option>)}
                    </select>
                    <button onClick={async () => { if (await confirm('program_config')) onSendFrame?.(CAN_ID_SET_FREE_TOOL, [parseInt(selectedFreeTool)], 'Program free tool config'); }} disabled={!isConnected} className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 rounded-lg text-xs font-semibold text-slate-200 transition">{t('flasher.config_program', 'Program')}</button>
                    <button onClick={() => queryAndSet(CAN_ID_FREE_TOOL_CONFIG_RESP, 1500, (d) => setFreeToolConfig(d[1] ?? null), 'free tool config')} disabled={!isConnected} className="px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 rounded-lg text-xs text-slate-200 transition">{t('flasher.query', 'Query')}</button>
                  </div>
                  {freeToolConfig !== null && <div className="text-[11px] text-slate-400">{t('flasher.config_currently', 'Currently configured:')} {freeToolConfig === 0 || freeToolConfig > 25 ? t('flasher.config_currently_none', 'none') : TOOL_PROFILES.find(t => t.id === freeToolConfig - 1)?.name ?? `#${freeToolConfig - 1}`}</div>}
                </div>

                <div className="bg-slate-900 border border-slate-800 p-4 rounded-lg">
                  <h3 className="text-sm font-semibold text-slate-200 mb-2">{t('flasher.config_peripheral_title', 'Peripheral Info & Serial Number (0x1A4/0x1A5)')}</h3>
                  <div className="flex items-end gap-3">
                    <div className="flex-1 space-y-1">
                      <label className="block text-xs font-semibold text-slate-300">{t('flasher.config_serial_label', 'New Serial Number:')}</label>
                      <input type="number" min="0" max="255" value={serialNumber} onChange={(e) => { setSerialNumber(e.target.value); setSerialError(''); }} className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs font-mono text-slate-300" />
                      {serialError && <div className="text-[11px] text-red-400">{serialError}</div>}
                    </div>
                    <button onClick={() => queryAndSet(CAN_ID_PERIPHERAL_INFO_RESP, 1500, (d) => setPeripheralInfo({ type: d[0], serial: d[1] }), 'peripheral info')} disabled={!isConnected} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 rounded-lg text-xs text-slate-200 transition">{t('flasher.query', 'Query')}</button>
                    <button onClick={async () => {
                      const serial = parseSerialNumber(serialNumber);
                      if (serial === null) { setSerialError(t('flasher.config_serial_invalid', 'The serial number must be a whole number from 0 to 255.')); return; }
                      if (await confirm('program_config')) onSendFrame?.(CAN_ID_SET_DEVICE_SERIAL, [serial], 'Program device serial');
                    }} disabled={!isConnected} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 rounded-lg text-xs text-slate-200 transition">{t('flasher.config_program', 'Program')}</button>
                  </div>
                  {peripheralInfo && <div className="text-[11px] text-slate-400 mt-2">{t('flasher.config_peripheral_type_label', 'Peripheral type:')} 0x{peripheralInfo.type.toString(16).padStart(2, '0')}{peripheralInfo.type === 0x03 ? ' (URTC)' : ''} &bull; {t('flasher.config_serial_field_label', 'Serial:')} {peripheralInfo.serial}</div>}
                </div>
              </div>
            )}

            {/* Progress Bar */}
            {flasherState.mode !== 'idle' && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-slate-300">{flasherState.statusText}</span>
                  <span className="text-amber-400 font-bold">{flasherState.progress}%</span>
                </div>
                <div className="w-full h-3 bg-slate-900 border border-slate-800 rounded-full overflow-hidden p-0.5">
                  <div className="h-full bg-gradient-to-r from-amber-500 to-amber-400 rounded-full transition-all duration-300 shadow-sm shadow-amber-500/30" style={{ width: `${flasherState.progress}%` }} />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right Column: Flasher Console Output Log */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm flex flex-col h-full min-h-[400px]">
          <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs font-mono text-slate-300">
            <span className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-amber-400" />
              {t('flasher.protocol_log_title', 'FLASHER PROTOCOL LOG')}
            </span>
            <span className="text-[10px] text-slate-500 flex items-center gap-1">
              {flasherState.mode === 'idle' && flasherState.progress === 100 ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : null}
              {t('flasher.hmac_crc_label', 'Ed25519 & CRC32')}
            </span>
          </div>

          <div className="flex-1 p-4 bg-slate-950 font-mono text-xs text-slate-300 space-y-1.5 overflow-y-auto max-h-[420px]">
            {flasherState.log.length === 0 ? (
              <div className="text-slate-500 italic">
                {t('flasher.log_ready', 'Ready. Select a firmware image and click "START CAN-OTA UPDATE".')}
              </div>
            ) : (
              flasherState.log.map((entry, idx) => (
                <div key={idx} className="leading-relaxed">{entry}</div>
              ))
            )}
          </div>
        </div>
      </div>

    </div>
  );
};
