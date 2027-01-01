// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { createHash } from 'node:crypto';
import CRC32 from 'crc-32';
import * as ids from '../../src/lib/generated/urtcCanIds';

// The bootloaders of the main board and of the expansion slave as far as a transfer can tell: they rebuild the image from the frames
// they are sent and check what the real ones check (the command that enters them, the hardware identifier, the size, the CRC-32, the
// order of the bytes, the signature record or the HMAC, the SHA-256 of the slave path and the declared version). Anything that does
// not add up is answered with a failed status. One object serves the unit tests and the browser tests.

export interface BoardFrame {
  id: number;
  data: number[];
}

export interface BootloaderExpectations {
  /** The signature record the board accepts (76 bytes); when given, an update without exactly this record fails. */
  record?: ArrayLike<number> | null;
  /** The HMAC the board accepts (32 bytes), for a bootloader of the earlier generation. */
  hmac?: ArrayLike<number> | null;
  /** The declared version: major and the 16-bit minor field. */
  version?: { major: number; minorField: number };
  /** Lose the final status of the main board: the update ends in silence. */
  loseFinalStatus?: boolean;
}

const VERIFY_INCOMPLETE = 0x01;
const VERIFY_CRC = 0x02;
const VERIFY_SIGNATURE = 0x03;

const u32 = (bytes: number[], at: number) => ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
const be32 = (value: number) => [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
const same = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.from(a).every((v, i) => v === b[i]);

interface Transfer {
  size: number;
  image: number[];
  pages: number;
  hmac: number[];
  digest: number[];
  record: number[];
  recordFrames: number;
}

const empty = (size = 0): Transfer => ({ size, image: [], pages: 0, hmac: [], digest: [], record: [], recordFrames: 0 });

export class BootloaderModel {
  /** The image of the last update that passed every check. */
  installed: Uint8Array | null = null;
  private main: Transfer | null = null;
  private slave: Transfer | null = null;
  private slaveListening = false;
  private slaveStatus = 0x01;
  private slaveReason = VERIFY_INCOMPLETE;

  constructor(private readonly expect: BootloaderExpectations = {}) {}

  private record(transfer: Transfer, data: number[]): void {
    if (data[0] !== transfer.recordFrames) return;
    transfer.recordFrames++;
    transfer.record.push(...data.slice(1, 8));
  }

  /** What is wrong with a finished transfer, or 0 when the image is installed. */
  private verify(transfer: Transfer, image: number[], end: number[], slave: boolean): number {
    if (image.length !== transfer.size) return VERIFY_INCOMPLETE;
    if ((CRC32.buf(Uint8Array.from(image)) >>> 0) !== u32(end, 0)) return VERIFY_CRC;
    const version = this.expect.version;
    if (version && (((end[4] << 8) | end[5]) !== version.major || ((end[6] << 8) | end[7]) !== version.minorField)) return VERIFY_SIGNATURE;
    if (this.expect.record && !same(transfer.record.slice(0, 76), this.expect.record)) return VERIFY_SIGNATURE;
    if (slave && !same(transfer.digest, createHash('sha256').update(Uint8Array.from(image)).digest())) return VERIFY_SIGNATURE;
    if (!slave && this.expect.hmac && !same(transfer.hmac, this.expect.hmac)) return VERIFY_SIGNATURE;
    this.installed = Uint8Array.from(image);
    return 0;
  }

  /** The frames the board sends when it receives one. */
  receive(id: number, data: number[]): BoardFrame[] {
    const status = (...bytes: number[]) => ({ id: ids.CAN_ID_STATUS, data: bytes });
    const slaveAnswer = (answerId: number, ...bytes: number[]) => [{ id: answerId, data: bytes }];
    switch (id) {
      case ids.CAN_ID_ENTER_BOOTLOADER:
        if (!same(data, ids.MAGIC_ENTER_BOOTLOADER)) return [];
        this.main = null;
        return [status(0x01)];
      case ids.CAN_ID_START_UPDATE: {
        const size = u32(data, 0);
        if (data.length !== 8 || u32(data, 4) !== ids.HARDWARE_ID_MAIN || size === 0) return [status(0xff)];
        this.main = empty(size);
        this.installed = null;
        return [status(0x02), status(0x03)];
      }
      case ids.CAN_ID_HMAC_CHUNK:
        this.main?.hmac.push(...data);
        return [];
      case ids.CAN_ID_BOOTLOADER_SIGNATURE_CHUNK:
        if (this.main) this.record(this.main, data);
        return [];
      case ids.CAN_ID_DATA: {
        const transfer = this.main;
        if (!transfer) return [];
        transfer.image.push(...data);
        if (transfer.image.length < (transfer.pages + 1) * ids.FLASH_PAGE_SIZE) return [];
        return [{ id: ids.CAN_ID_PAGE_ACK, data: be32(transfer.pages++) }];
      }
      case ids.CAN_ID_END_UPDATE: {
        const transfer = this.main;
        if (!transfer) return [status(0xff)];
        this.main = null;
        const wrong = this.verify(transfer, transfer.image, data, false);
        if (this.expect.loseFinalStatus) return [];
        return [wrong ? status(0x05, wrong) : status(0x04)];
      }
      case ids.CAN_ID_SLAVE_ENTER_BOOTLOADER:
        if (same(data, ids.MAGIC_ENTER_BOOTLOADER)) { this.slave = null; this.slaveStatus = 0x01; this.slaveListening = true; }
        return [];
      case ids.CAN_ID_SLAVE_START_UPDATE:
        // the slave application does not take updates: its bootloader has to be entered first
        if (!this.slaveListening || data.length !== 8 || u32(data, 4) !== ids.HARDWARE_ID_SLAVE || u32(data, 0) === 0) { this.slaveStatus = 0xff; return []; }
        this.slave = empty(u32(data, 0));
        this.installed = null;
        this.slaveStatus = 0x03;
        return [];
      case ids.CAN_ID_SLAVE_DIGEST_CHUNK:
        this.slave?.digest.push(...data);
        return [];
      case ids.CAN_ID_SLAVE_RECORD_CHUNK:
        if (this.slave) this.record(this.slave, data);
        return [];
      case ids.CAN_ID_SLAVE_DATA:
        this.slave?.image.push(...data);
        return [];
      case ids.CAN_ID_SLAVE_END_UPDATE: {
        const transfer = this.slave;
        if (!transfer) { this.slaveStatus = 0xff; return []; }
        this.slave = null;
        // the last frame is padded to eight bytes
        const image = transfer.image.length - transfer.size < 8 ? transfer.image.slice(0, transfer.size) : transfer.image;
        const wrong = this.verify(transfer, image, data, true);
        this.slaveReason = wrong;
        this.slaveStatus = wrong ? 0x05 : 0x04;
        return [];
      }
      case ids.CAN_ID_SLAVE_STATUS:
        return slaveAnswer(ids.CAN_ID_SLAVE_STATUS, this.slaveStatus);
      case ids.CAN_ID_SLAVE_VERIFY_FAIL_REASON:
        return slaveAnswer(ids.CAN_ID_SLAVE_VERIFY_FAIL_REASON, this.slaveReason);
      default:
        return [];
    }
  }
}
