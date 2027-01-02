// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, X } from 'lucide-react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { ToolCatalog } from './components/ToolCatalog';
import { OledDisplay } from './components/OledDisplay';
import { HardwarePanel } from './components/HardwarePanel';
// The tabs that are not on screen at start are loaded when first opened, which keeps the first download small.
const CanBusAnalyzer = lazy(() => import('./components/CanBusAnalyzer').then(m => ({ default: m.CanBusAnalyzer })));
const FlasherStudio = lazy(() => import('./components/FlasherStudio').then(m => ({ default: m.FlasherStudio })));
const ThermalCameraViewer = lazy(() => import('./components/ThermalCameraViewer').then(m => ({ default: m.ThermalCameraViewer })));
const SpecsAndBomViewer = lazy(() => import('./components/SpecsAndBomViewer').then(m => ({ default: m.SpecsAndBomViewer })));
const TesterStudio = lazy(() => import('./components/TesterStudio').then(m => ({ default: m.TesterStudio })));
import { ConfirmDialog } from './components/ConfirmDialog';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useFlashGuard } from './hooks/useFlashGuard';
import { NodePickerDialog } from './components/NodePickerDialog';
import { useNodePicker } from './hooks/useNodePicker';
import { usePwa } from './hooks/usePwa';
import { TOOL_PROFILES } from './data/toolsData';
import { HardwareState, CanFrame, ExpansionBoardType } from './types';
import { useSerialCanBus } from './hooks/useSerialCanBus';
import { useTraceReplay } from './hooks/useTraceReplay';
import { checkServedVersion } from './lib/selfUpdate';
import { useFlasher } from './hooks/useFlasher';
import { useConfirmAction } from './hooks/useConfirmAction';
import {
  THIS_HARDWARE_ID, SLAVE_HARDWARE_ID, APP_MAX_SIZE, SLAVE_APP_MAX_SIZE,
  FirmwareManifest, compareVersions, formatVersion, computeSha256Hex
} from './lib/flasher';
import { BoardVersionInfo, SlaveVersionInfo, SlaveAppVersionInfo, installedVersion } from './lib/boardVersion';
import { RemoteFirmware, downloadAsset, downloadAssetText, digestMismatch, GithubReleaseError } from './lib/githubRelease';
import { readPublishedManifest, requireReadableSidecar, UnreadablePublishedFile } from './lib/publishedFiles';
import { resolveSignature } from './lib/firmwareSignature';
import { DOWNGRADE_SUFFIX, parseDowngradeOrder, parseImgsig } from './lib/flashFrames';
import { checkReleaseSignature } from './lib/releaseSignature';
import { validateImage, checkSidecar, resolveVersion } from './lib/firmwareImage';
import { HeaderPolicy, inspectImage, headerVersionText, hex32, versionPartsFromName } from './lib/imageHeader';
import { parseCustomFrame, customFrameErrorText } from './lib/customFrame';
import { parseHexBytes } from './lib/hexBytes';
import { BUNDLED_FIRMWARE } from './lib/bundledFirmware';
import { CAN_ID_QUERY_ACTIVE_TOOL } from './lib/canIds';
import { createBatcher, Batcher } from './lib/frameBatcher';
import { summarizeBoardFrames, heaterToolId, BoardStatus, NO_BOARD_STATUS } from './lib/boardTelemetry';
import { BusWarning, busWarnings, loadThresholds, profileFromFrame } from './lib/busHealth';
import { distinctRates, parseHealthInfo, rateText } from './lib/healthInfo';
import { planPreset } from './lib/simPresets';
import { rawSendPolicy, ActionKind } from './lib/dangerousActions';
import { planControlSend, runControlSend, confirmPlan, stopFrameFor, canHoldTool } from './lib/controlSandbox';
import { CutReason, clampHoldSeconds, loadHoldSeconds, saveHoldSeconds } from './lib/controlHeartbeat';
import { loadRealSend, saveRealSend, loadRequireSignature, saveRequireSignature, loadAllowUnsigned, saveAllowUnsigned, unsignedDecision, signedWithDevKey } from './lib/sendSettings';
import { useControlSession } from './hooks/useControlSession';
import { cutMessage, stopMessage } from './lib/controlCutMessage';
import { runAllSafeOff } from './lib/safeOff';
import { confirmedOff } from './lib/adapterRefusals';
import { downloadBlob } from './lib/download';

export type { BoardVersionInfo, SlaveVersionInfo, SlaveAppVersionInfo };

export default function App() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'control' | 'oled' | 'can' | 'flasher' | 'thermal' | 'specs' | 'tester'>('control');
  
  // CAN Bus Frames Log
  const [canFrames, setCanFrames] = useState<CanFrame[]>([]);

  // Own seq counter for this list specifically: canFrames mixes real frames
  // (already carrying a seq minted by useSerialCanBus's own counter) with
  // simulated ones built locally in logCanFrame() below, which never pass
  // through useSerialCanBus at all. Re-stamping every entry here with a
  // single shared counter guarantees uniqueness within THIS list - relying
  // on the incoming value could collide, since a simulated frame's locally
  // -assigned seq and a real frame's useSerialCanBus-assigned seq are drawn
  // from independent counters that both start at 1.
  const canFramesSeqRef = useRef(0);

  // What the real board has said (0x111): the tool it reports and its fault
  // state. Tester Studio works from this, never from the simulator below.
  const [boardStatus, setBoardStatus] = useState<BoardStatus>(NO_BOARD_STATUS);
  // What the health frames of the heads say about the bus (lib/busHealth.ts); empty while the bus has nothing to say.
  const [busHealth, setBusHealth] = useState<BusWarning[]>([]);
  // The bus speed the heads declare in their identity frames (lib/healthInfo.ts): the distinct rates in bit/s, or null while no identity frame was heard, or [] when the heads declare nothing.
  const [busRates, setBusRates] = useState<number[] | null>(null);
  const infoFramesRef = useRef<number[][]>([]);

  // The bus can deliver dozens of frames per second. Updating the screen once
  // per frame re-rendered the whole app each time, so frames are collected and
  // applied together a few times per second (see lib/frameBatcher.ts).
  const batcherRef = useRef<Batcher<CanFrame> | null>(null);
  if (batcherRef.current === null) {
    batcherRef.current = createBatcher<CanFrame>((frames) => {
      const stamped = frames.map(f => ({ ...f, seq: ++canFramesSeqRef.current }));
      setCanFrames(prev => [...stamped.reverse(), ...prev].slice(0, 100));

      const facts = summarizeBoardFrames(frames);
      if (facts.status) setBoardStatus(facts.status);
      if (facts.infoFrames) {
        // the last identity frames (one every ten seconds per head) are kept, so that two heads are judged together
        infoFramesRef.current = [...infoFramesRef.current, ...facts.infoFrames].slice(-8);
        setBusRates(distinctRates(infoFramesRef.current));
      }
      if (facts.healthFrames || facts.infoFrames) {
        // the judgement of the bus: the speeds the heads declare, and the symptoms of the health frames heard since the last batch (a head at another speed cannot be heard)
        const profiles = (facts.healthFrames ?? []).map(profileFromFrame).filter((profile): profile is NonNullable<typeof profile> => profile !== null);
        const declared = infoFramesRef.current.map((frame) => parseHealthInfo(frame)?.rate_bps ?? null);
        setBusHealth(busWarnings(profiles, false, [], loadThresholds(typeof localStorage === 'undefined' ? undefined : localStorage), declared));
      }
      setHardwareState(prev => {
        const next = { ...prev, canActive: true, lastCanTimestamp: Date.now() };
        if (facts.status) {
          // The sandbox panels mirror the tool the real board reports.
          const toolId = facts.status.toolId ?? 0;
          next.jumpers = [Boolean(toolId & 0x01), Boolean(toolId & 0x02), Boolean(toolId & 0x04), Boolean(toolId & 0x08), Boolean(toolId & 0x10)];
          next.systemError = facts.status.systemError;
          next.systemErrorMessage = facts.status.errorMessage;
        }
        return next;
      });
      if (facts.heaterTemp !== undefined) {
        const temp = facts.heaterTemp;
        const toolId = heaterToolId(boardToolIdRef.current);
        setLiveReadings(r => ({ ...r, [toolId]: temp }));
      }
    }, { delayMs: 100, maxItems: 200 });
  }
  const boardToolIdRef = useRef<number | null>(null);
  boardToolIdRef.current = boardStatus.toolId;
  useEffect(() => () => batcherRef.current?.dispose(), []);

  const handleFrameReceived = useCallback((frame: CanFrame) => { batcherRef.current!.push(frame); }, []);

  const serialCan = useSerialCanBus(handleFrameReceived);
  // The tool heads of the bus: found and selected from a window of their own; with one head, or with the extension off, nothing changes.
  const nodePicker = useNodePicker(serialCan);
  const pwa = usePwa();
  const [headsOpen, setHeadsOpen] = useState(false);
  // A higher version served next to this page: the person is told and decides; nothing reloads by itself.
  const [servedNewer, setServedNewer] = useState<string | null>(null);
  useEffect(() => {
    if (!import.meta.env.PROD || typeof __APP_VERSION__ === 'undefined' || window.location.protocol === 'file:') return;
    let cancelled = false;
    void checkServedVersion(__APP_VERSION__, (url, init) => fetch(url, init)).then((result) => {
      if (!cancelled && result.state === 'newer') setServedNewer(result.served);
    });
    return () => { cancelled = true; };
  }, []);

  // A recording played into the log and the panels with no board; it never plays while a real board is connected.
  const traceReplay = useTraceReplay(serialCan.injectReplayedFrame, serialCan.isConnected, () => { if (!serialCan.isConnected) setBoardStatus(NO_BOARD_STATUS); });

  // Real feature detection, not a browser-name sniff - matches the same
  // 'serial' in navigator check useSerialCanBus.ts's own connect() already
  // gates on before calling navigator.serial.requestPort(). That existing
  // check only ever surfaces as an alert() after the user clicks Connect;
  // this mirrors it as a banner shown up front, before any connection
  // attempt, on every unsupported browser (Firefox/Safari today, whatever
  // else lacks Web Serial tomorrow) rather than naming browsers directly.
  const isWebSerialUnsupported = typeof navigator === 'undefined' || !('serial' in navigator);

  // Hardware state
  const [hardwareState, setHardwareState] = useState<HardwareState>({
    jumpers: [false, false, false, false, false], // ID 0 by default (T12 Soldering Station)
    freeConfigFramId: 0,
    systemError: false,
    systemErrorMessage: '',
    canActive: true,
    lastCanTimestamp: Date.now(),
    ledMode: 'auto',
    ledOverrideColor: { r: 0, g: 0, b: 0 },
    ledOverrideExpires: 0,
    ringLedBrightness: 80,
    ringLedStrobe: false,
    expansionBoard: 'none',
    expansionMotorCurrent: 2.0,
    oledInverted: false,
    oledNightMode: false,
    oledShowSplash: false,
    framSavedSetpoints: { 0: 320, 1: 1.5, 9: 0, 10: 215 },
    framLastWriteTime: '2026-08-03 09:40:00'
  });

  // Active Tool ID calculated from 5 jumpers or free config
  const jumperDecimal = hardwareState.jumpers.reduce((acc, bit, idx) => acc + (bit ? (1 << idx) : 0), 0);
  const isFreeConfig = jumperDecimal === 31;
  const activeToolId = isFreeConfig ? hardwareState.freeConfigFramId : jumperDecimal;
  const isInvalidToolId = activeToolId > 24 && activeToolId !== 31;

  const activeTool = TOOL_PROFILES.find(t => t.id === activeToolId) || TOOL_PROFILES[0];

  // Setpoint & Live reading state
  const [setpoints, setSetpoints] = useState<Record<number, number>>(() => {
    const initial: Record<number, number> = {};
    TOOL_PROFILES.forEach(t => {
      initial[t.id] = t.defaultSetpoint;
    });
    return initial;
  });

  const [liveReadings, setLiveReadings] = useState<Record<number, number>>(() => {
    const initial: Record<number, number> = {};
    TOOL_PROFILES.forEach(t => {
      initial[t.id] = t.defaultSetpoint;
    });
    return initial;
  });

  // Cosmetic sandbox toggle for the Control/OLED/Specs demo tabs only (which
  // tool profiles a given firmware build would unlock) - unrelated to the
  // real, queried board version shown in Flasher/Tester Studio once connected.
  const [firmwareVersion, setFirmwareVersion] = useState<string>('0.1.0');
  const handleSetFirmwareVersion = (ver: string) => {
    setFirmwareVersion(ver);
    logSimFrame('0x7F9', `00 03 03 CC 01 00 00 ${ver === '0.0.0' ? '00' : '01'}`, `Sandbox firmware version switched to v${ver}`, 'Rx');
  };

  const flasher = useFlasher(serialCan);
  const [boardVersion, setBoardVersion] = useState<BoardVersionInfo | null>(null);

  const [slaveVersion, setSlaveVersion] = useState<SlaveVersionInfo | null>(null);

  const handleQueryVersion = async () => {
    setBoardVersion(await flasher.queryVersion());
  };

  const [slaveAppVersion, setSlaveAppVersion] = useState<SlaveAppVersionInfo | null>(null);
  const handleQuerySlaveApp = async () => {
    setSlaveAppVersion(await flasher.queryExpansionApplication());
  };

  const handleQuerySlaveVersion = async () => {
    setSlaveVersion(await flasher.queryExpansionVersion());
  };

  // Adds a SIMULATED frame to the log. It is only ever local: it is never
  // transmitted, it is flagged in the log, and it never counts as something the
  // board said. While a real board is connected no simulated answer (Rx) is
  // produced at all, so it cannot be mistaken for the board's.
  const logSimFrame = (idHex: string, dataHex: string, desc: string, direction: 'Tx' | 'Rx' = 'Tx') => {
    if (direction === 'Rx' && serialCan.isConnected) return;

    // A frame whose identifier or bytes are not valid hexadecimal is not logged: it would show a 0 that nobody typed.
    const parsedId = parseCustomFrame(idHex, '');
    const dataBytes = parseHexBytes(dataHex);
    if (parsedId.ok === false || dataBytes === null) return;
    const idNum = parsedId.id;
    const now = new Date();
    const timestamp = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}.${now.getMilliseconds().toString().padStart(3, '0')}`;

    const frame: CanFrame = {
      id: idNum,
      idHex,
      dlc: dataBytes.length,
      data: dataBytes,
      dataHex,
      timestamp,
      direction,
      description: desc,
      simulated: true,
      seq: ++canFramesSeqRef.current
    };

    setCanFrames(prev => [frame, ...prev.slice(0, 99)]);
    setHardwareState(prev => ({ ...prev, canActive: true, lastCanTimestamp: Date.now() }));
  };

  // Periodic simulation loop (CAN watchdog LED reset). Mount-once: reads the
  // latest state via the functional setState updater instead of closing over
  // `hardwareState` directly, so this doesn't need hardwareState (or any other
  // state) in its dependency array. hardwareState.lastCanTimestamp is bumped
  // on every incoming CAN frame, so depending on hardwareState here would
  // tear down and recreate the interval on every single frame, undermining
  // the very inactivity watchdog it implements (activeToolId/setpoints
  // aren't even read by the effect body).
  useEffect(() => {
    const interval = setInterval(() => {
      setHardwareState(prev => {
        let next = prev;

        // Check LED override timeout (10 seconds)
        if (prev.ledMode === 'override' && Date.now() > prev.ledOverrideExpires) {
          next = { ...next, ledMode: 'auto' };
        }

        // Check CAN active timeout (1.5 seconds)
        if (prev.canActive && Date.now() - prev.lastCanTimestamp > 1500) {
          next = { ...next, canActive: false };
        }

        return next; // same reference when nothing changed - no extra re-render
      });
    }, 200);

    return () => clearInterval(interval);
  }, []);

  // On a fresh connect, hardwareState.jumpers still holds whatever it was
  // initialized/left at (ID 0 on first load, or the previous session's last
  // -known value on a reconnect) - it only gets corrected once the board
  // spontaneously broadcasts a CAN_ID_ACTIVE_TOOL_RESP (0x111), e.g. after a
  // physical jumper change. If nothing changes the jumpers after connecting,
  // the UI would silently keep showing a stale/wrong tool ID indefinitely.
  // Actively querying CAN_ID_QUERY_ACTIVE_TOOL (0x110) right after connecting
  // prompts the board to answer immediately with its real current state -
  // the response is parsed by the existing 0x111 handling in
  // handleFrameReceived above, so no extra parsing logic is needed here.
  useEffect(() => {
    if (serialCan.isConnected) {
      serialCan.sendFrame(CAN_ID_QUERY_ACTIVE_TOOL, [0x00], 'Query active tool jumpers on connect').catch(console.error);
    }
  }, [serialCan.isConnected]);

  // Closing the page, or disconnecting, switches every running actuator off first.
  useEffect(() => {
    const switchOff = () => { void runAllSafeOff(); };
    window.addEventListener('pagehide', switchOff);
    window.addEventListener('beforeunload', switchOff);
    return () => {
      window.removeEventListener('pagehide', switchOff);
      window.removeEventListener('beforeunload', switchOff);
    };
  }, []);

  // Something that STOP ALL could not switch off is said on screen: it is never taken as done.
  const [stopAllFailed, setStopAllFailed] = useState(false);
  const handleStopAll = async () => {
    setStopAllFailed(false);
    const { failed } = await runAllSafeOff();
    setStopAllFailed(failed > 0);
  };

  // True from the first click on an update until it ends, the download and the checks before the first frame included.
  const [preparing, setPreparing] = useState(false);
  const transferring = preparing || flasher.flasherState.mode !== 'idle';
  useFlashGuard(transferring);

  const handleDisconnect = async () => {
    if (transferring) {
      if (!window.confirm(t('flasher.confirm_disconnect_busy', 'A firmware transfer is running. Disconnecting stops it, and a board that is being updated stays in update mode until it is updated or powered off and on. Disconnect anyway?'))) return;
      flasher.cancel();
    }
    await runAllSafeOff();
    await serialCan.disconnect();
  };

  // What the board reported is only valid while it is connected.
  useEffect(() => {
    if (!serialCan.isConnected) {
      setBoardStatus(NO_BOARD_STATUS); setBusHealth([]); setBusRates(null); infoFramesRef.current = [];
      // the versions belong to the board that answered them: the next one is another until it says so
      setBoardVersion(null); setSlaveVersion(null); setSlaveAppVersion(null);
    }
  }, [serialCan.isConnected]);

  // Handle jumper toggle (sandbox only: it changes the simulated board, nothing is sent)
  const handleJumperToggle = (idx: number) => {
    const nextJumpers = [...hardwareState.jumpers];
    nextJumpers[idx] = !nextJumpers[idx];
    const nextId = nextJumpers.reduce((acc, bit, i) => acc + (bit ? (1 << i) : 0), 0);
    const resolvedId = nextId === 31 ? hardwareState.freeConfigFramId : nextId;
    setHardwareState(prev => ({ ...prev, jumpers: nextJumpers }));
    logSimFrame('0x111', `${resolvedId.toString(16).toUpperCase().padStart(2, '0')} 00 00 00`, `Active Tool ID Changed to #${resolvedId}`, 'Rx');
  };

  // Handle direct tool selection from catalog (sandbox only: nothing is sent)
  const handleSelectToolFromCatalog = (id: number) => {
    // Set 5-bit jumpers corresponding to ID
    const jumpers = [
      Boolean(id & 0x01),
      Boolean(id & 0x02),
      Boolean(id & 0x04),
      Boolean(id & 0x08),
      Boolean(id & 0x10)
    ];
    setHardwareState(prev => ({ ...prev, jumpers }));
    logSimFrame('0x111', `${id.toString(16).toUpperCase().padStart(2, '0')} 00 00 00`, `Catalog Selected Tool #${id} (${TOOL_PROFILES[id]?.name})`, 'Rx');
  };

  // Setpoint change in the sandbox: it moves the simulated setpoint only. A real
  // setpoint is set from Tester Studio, which uses each tool's own command and
  // its safeguards.
  const handleSetpointChange = (val: number) => {
    setSetpoints(prev => ({ ...prev, [activeToolId]: val }));
  };

  // Save to F-RAM in the sandbox: snapshots the simulated setpoints.
  // The only way this tab reaches the bus: with a board connected the button sends to the real bus (always real, shown as such), the frame is checked
  // against the limits of the tool, and the person confirms every single frame (a drill or a laser that is on asks again only for a change of power over the
  // percentage of controlConfig.json). See lib/controlSandbox.ts.
  const [realSendMessage, setRealSendMessage] = useState('');
  const activePowerRef = useRef<Record<number, number>>({});
  const [holdSeconds, setHoldSeconds] = useState<number>(() => loadHoldSeconds(typeof localStorage === 'undefined' ? undefined : localStorage));
  const browserStorage = () => (typeof localStorage === 'undefined' ? undefined : localStorage);
  const [realSendEnabled, setRealSendEnabled] = useState<boolean>(() => loadRealSend(browserStorage()));
  const [requireSignature, setRequireSignature] = useState<boolean>(() => loadRequireSignature(browserStorage()));
  const handleRealSendEnabled = (value: boolean) => { setRealSendEnabled(value); saveRealSend(browserStorage(), value); };
  const [allowUnsigned, setAllowUnsigned] = useState<boolean>(() => loadAllowUnsigned(browserStorage()));
  const handleAllowUnsigned = (value: boolean) => { setAllowUnsigned(value); saveAllowUnsigned(browserStorage(), value); };
  const handleRequireSignature = (value: boolean) => { setRequireSignature(value); saveRequireSignature(browserStorage(), value); };
  const handleHoldSecondsChange = (seconds: number) => {
    const clean = clampHoldSeconds(seconds);
    setHoldSeconds(clean);
    saveHoldSeconds(typeof localStorage === 'undefined' ? undefined : localStorage, clean);
  };
  // What a tool of the Control tab keeps on is cut at once (STOP, the time, focus, the tab, the connection, the switch, the page): see hooks/useControlSession.ts.
  const sendControlFrame = (id: number, data: number[]) => serialCan.sendFrame(id, data, 'Sent from the Control tab');
  // The STOP button says itself what happened, once every off frame is known to have gone out or not.
  const stopButtonRef = useRef<{ sessionOff: Promise<boolean> | null } | null>(null);
  const controlSession = useControlSession({
    connected: serialCan.isConnected, tabActive: activeTab === 'control', allowed: realSendEnabled, send: sendControlFrame,
    onEnd: (reason: CutReason, offSent: Promise<boolean>) => {
      activePowerRef.current = {};
      if (stopButtonRef.current) { stopButtonRef.current.sessionOff = offSent; return; }
      void offSent.then((sent) => {
        const message = cutMessage(reason, sent);
        if (message) setRealSendMessage(t(message.key, message.fallback, { reason }));
      });
    },
  });
  const controlPlan = () => planControlSend({
    connected: serialCan.isConnected && realSendEnabled, toolId: activeToolId, activePower: activePowerRef.current[activeToolId] ?? null,
    value: setpoints[activeToolId] ?? activeTool.defaultSetpoint, toolMin: activeTool.minVal, toolMax: activeTool.maxVal,
  });
  const askControl = (kind: ActionKind, options: { value?: number; second?: boolean }) => {
    if (!options.second) return confirm(kind, { value: options.value });
    const message = kind === 'laser'
      ? t('toolcatalog.real_second_laser', 'SECOND CONFIRMATION. The laser will be armed and will fire at {{value}} % now. Is the area clear and the eye protection on? STOP stays visible.', { value: options.value })
      : t('toolcatalog.real_second_drill', 'SECOND CONFIRMATION. The drill will spin at {{value}} RPM now. Is everything clear of the tool? STOP stays visible.', { value: options.value });
    return confirm(kind, { value: options.value, message });
  };
  const handleRealHold = async () => {
    const plan = controlPlan();
    if (plan.kind !== 'confirm' || !plan.heartbeat) return;
    if (!(await confirmPlan(plan, askControl))) { setRealSendMessage(t('toolcatalog.real_send_cancelled', 'Cancelled. Nothing was sent.')); return; }
    controlSession.startHold({ id: plan.id, data: plan.data, offData: plan.offData }, holdSeconds);
    setRealSendMessage(t('toolcatalog.real_held', 'Holding {{value}}: refreshed every 100 ms for {{seconds}} s. It ends on STOP, when the time is up, when the window loses focus, when you leave this tab or when the connection is lost.', { value: plan.value, seconds: holdSeconds }));
  };
  const handleRealStop = async () => {
    const pressed: { sessionOff: Promise<boolean> | null } = { sessionOff: null };
    stopButtonRef.current = pressed;
    try { controlSession.stop(); } finally { stopButtonRef.current = null; }
    activePowerRef.current = {};
    const stop = stopFrameFor(activeToolId);
    let ownOff: boolean | null = null;
    if (stop && serialCan.isConnected) {
      try { await confirmedOff(() => sendControlFrame(stop.id, stop.data)); ownOff = true; } catch (error) { ownOff = false; console.error(error); }
    }
    const message = stopMessage(pressed.sessionOff ? await pressed.sessionOff : null, ownOff);
    setRealSendMessage(t(message.key, message.fallback, { reason: 'stop' }));
  };
  const handleRealSetpointSend = async () => {
    const plan = controlPlan();
    try {
      const outcome = await runControlSend(plan, askControl, (id, data) => sendControlFrame(id, data));
      if (outcome === 'sent' && plan.kind === 'confirm') {
        controlSession.rememberSingle({ id: plan.id, data: plan.data, offData: plan.offData });
        if (plan.second) activePowerRef.current = { ...activePowerRef.current, [activeToolId]: plan.value };
        setRealSendMessage(t('toolcatalog.real_send_sent', 'Sent to the board: 0x{{id}} {{data}}', {
          id: plan.id.toString(16).toUpperCase().padStart(3, '0'), data: plan.data.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(' '),
        }));
      } else if (outcome === 'unsupported') setRealSendMessage(t('toolcatalog.real_send_unsupported', 'This tool has no single frame that can be sent from this tab; use Tester Studio. Nothing was sent.'));
      else if (outcome === 'out_of_range') setRealSendMessage(t('toolcatalog.real_send_out_of_range', 'The value is outside the limits of the tool. Nothing was sent.'));
      else if (outcome === 'cancelled') setRealSendMessage(t('toolcatalog.real_send_cancelled', 'Cancelled. Nothing was sent.'));
    } catch (error) {
      console.error(error);
      setRealSendMessage(t('toolcatalog.real_send_failed', 'Not sent: the transmission to the board failed.'));
    }
  };

  const handleSaveToFram = () => {
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
    setHardwareState(prev => ({
      ...prev,
      framSavedSetpoints: { ...setpoints },
      framLastWriteTime: nowStr
    }));
    logSimFrame('0x191', '01 00 00 01 40 00 00 00', 'Simulated F-RAM snapshot saved', 'Rx');
  };

  // Custom CAN send - raw frame injector (CanBusAnalyzer). Validated the same
  // way as its twin, tester/GlobalPanels.tsx's CustomFramePanel: an invalid
  // identifier or byte is refused with a message, never masked or dropped.
  const confirm = useConfirmAction();
  const tabFallback = <div className="p-4 text-xs text-slate-400" role="status">{t('app.loading', 'Loading...')}</div>;
  const handleSendCustomFrame = async (idHex: string, dataHex: string, desc: string) => {
    const parsed = parseCustomFrame(idHex, dataHex);
    if (parsed.ok === false) {
      alert(customFrameErrorText(t, parsed.error));
      return;
    }
    const bytes = parsed.data;
    const rawId = parsed.id.toString(16).toUpperCase().padStart(3, '0');
    const safeIdHex = `0x${rawId}`;
    const safeDataHex = bytes.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

    if (serialCan.isConnected) {
      // A real board: identifiers only the board transmits are refused, and writes to its memory, bootloader commands and actuator commands are confirmed.
      const policy = rawSendPolicy(parsed.id);
      if (policy.kind === 'blocked') {
        alert(t('confirm.raw_blocked', 'Identifier 0x{{id}} is only ever sent by the board; sending it from here would collide with the board and feed false data to the other devices on the bus.', { id: rawId }));
        return;
      }
      if (policy.kind === 'confirm') {
        const message = policy.reason === 'memory'
          ? t('confirm.raw_memory', 'Identifier 0x{{id}} writes to the non-volatile memory of the board and stays after a restart.', { id: rawId })
          : policy.reason === 'bootloader'
            ? t('confirm.raw_bootloader', 'Identifier 0x{{id}} is a bootloader command; it can leave the board in update mode until it is updated or powered off and on.', { id: rawId })
            : t('confirm.raw_actuator', 'Identifier 0x{{id}} commands an actuator; it can move, heat or fire.', { id: rawId });
        if (!(await confirm('raw_frame', { message }))) return;
      }
      serialCan.sendFrame(parsed.id, bytes, desc).catch(console.error); // sendFrame adds it to the log
    } else {
      logSimFrame(safeIdHex, safeDataHex, desc, 'Tx');
    }

    // Handle special command triggers
    if (safeIdHex.toLowerCase() === '0x100' && bytes.length >= 3) {
      setHardwareState(prev => ({
        ...prev,
        ledMode: 'override',
        ledOverrideColor: { r: bytes[0], g: bytes[1], b: bytes[2] },
        ledOverrideExpires: Date.now() + 10000
      }));
    }
  };

  // Preset triggers. See lib/simPresets.ts: with a board connected only a plain
  // query is sent; everything else is a flagged, local demonstration.
  const handleTriggerPreset = (presetId: string) => {
    const plan = planPreset(presetId, { connected: serialCan.isConnected, activeToolId, activeToolName: activeTool.name });
    if (plan.realQuery) {
      serialCan.sendFrame(plan.realQuery.id, plan.realQuery.data, plan.realQuery.description).catch(console.error);
    }
    for (const f of plan.simulated) {
      if (f.delayMs > 0) setTimeout(() => logSimFrame(f.idHex, f.dataHex, f.description, f.direction), f.delayMs);
      else logSimFrame(f.idHex, f.dataHex, f.description, f.direction);
    }
    if (plan.led) {
      const led = plan.led;
      setHardwareState(prev => ({ ...prev, ledMode: 'override', ledOverrideColor: led, ledOverrideExpires: Date.now() + 10000 }));
    }
  };

  // Replay boot splash. Clears any timer from a previous, still-pending call
  // before scheduling a new one - without this, clicking "Replay Splash"
  // again while the 2.5s animation is already running left BOTH timeouts
  // alive: the first one (from the earlier click) would still fire at its
  // own original 2.5s mark and turn the splash off early, cutting the second
  // replay short instead of giving it its own full 2.5s. Also fires on a
  // successful main-board CAN-OTA update (see handleStartCanOta above), so
  // this guards that path too, not just the manual button.
  const splashTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleResetSplash = () => {
    if (splashTimeoutRef.current) clearTimeout(splashTimeoutRef.current);
    setHardwareState(prev => ({ ...prev, oledShowSplash: true }));
    splashTimeoutRef.current = setTimeout(() => {
      splashTimeoutRef.current = null;
      setHardwareState(prev => ({ ...prev, oledShowSplash: false }));
    }, 2500);
  };

  // <file>.manifest.json sidecar, mirroring the Python flasher's own
  // URTCFlasher._check_manifest. An image of the newest GitHub release brings its
  // sidecar among the release assets (a failed download is an error there: going on
  // without it would ask for a signing key instead of using the published signature);
  // a bundled image has it next to it in /firmware/; a browser-picked File has none.
  const unreadableText = (name: string) => t('flasher.err_published_unreadable', '{{name}} is next to the image but cannot be read, so the image cannot be checked: nothing was sent. Download the image and its files again, or remove {{name}} only if you know where the image comes from.', { name });

  const tryFetchManifest = async (fileName: string, remote?: RemoteFirmware): Promise<FirmwareManifest | null> => {
    let text: string;
    try {
      if (remote) {
        if (!remote.manifest) return null;
        text = await downloadAssetText(fetch, remote.manifest);
      } else {
        const res = await fetch(`${import.meta.env.BASE_URL}firmware/${fileName}.manifest.json`);
        // A server that answers a missing file with its start page has no manifest.
        if (!res.ok || (res.headers.get('content-type') ?? '').includes('text/html')) return null;
        text = await res.text();
      }
    } catch {
      if (remote) throw new Error(t('flasher.err_manifest_download', 'The manifest of this image could not be downloaded from the GitHub release.'));
      return null;
    }
    try {
      return readPublishedManifest(text);
    } catch {
      throw new Error(unreadableText(`${fileName}.manifest.json`));
    }
  };

  // <file>.imgsig: the 76-byte Ed25519 record of the image, as 152 hexadecimal digits. Same sources as the manifest (a file picked with the image, an asset of the
  // GitHub release, or the bundled /firmware/ folder). Null when there is none; a file that is there but is not a record is an error and never ignored.
  const tryFetchRecord = async (fileName: string, remote?: RemoteFirmware, recordFile?: File | null): Promise<Uint8Array | null> => {
    let text: string | null = null;
    try {
      if (recordFile) {
        text = await recordFile.text();
      } else if (remote) {
        if (!remote.record) return null;
        text = await downloadAssetText(fetch, remote.record);
      } else {
        const res = await fetch(`${import.meta.env.BASE_URL}firmware/${fileName}.imgsig`);
        const type = res.headers.get('content-type') ?? '';
        if (res.ok && !type.includes('text/html')) text = await res.text();
      }
    } catch {
      if (remote) throw new Error(t('flasher.err_record_download', 'The signature record of this image could not be downloaded from the GitHub release.'));
      return null;
    }
    if (text === null) return null;
    try {
      return parseImgsig(text);
    } catch {
      throw new Error(t('flasher.err_record_bad', 'The signature record is not valid: it must hold exactly 152 hexadecimal digits on one line.'));
    }
  };

  // <file>.downgrade: the signed order that allows this image over a newer version. Only looked for when a downgrade is asked for; same sources as the record,
  // and, like it, a file that is there but is not an order is an error.
  const tryFetchDowngradeOrder = async (fileName: string, remote?: RemoteFirmware, orderFile?: File | null): Promise<Uint8Array | null> => {
    let text: string | null = null;
    try {
      if (orderFile) {
        text = await orderFile.text();
      } else if (remote) {
        if (!remote.downgrade) return null;
        text = await downloadAssetText(fetch, remote.downgrade);
      } else {
        const res = await fetch(`${import.meta.env.BASE_URL}firmware/${fileName}${DOWNGRADE_SUFFIX}`);
        const type = res.headers.get('content-type') ?? '';
        if (res.ok && !type.includes('text/html')) text = await res.text();
      }
    } catch {
      if (remote) throw new Error(t('flasher.err_downgrade_order_download', 'The signed downgrade order of this image could not be downloaded from the GitHub release.'));
      return null;
    }
    if (text === null) return null;
    try {
      return parseDowngradeOrder(text);
    } catch {
      throw new Error(t('flasher.err_downgrade_order_bad', 'The signed downgrade order is not valid: it must hold exactly 152 hexadecimal digits on one line.'));
    }
  };

  const loadFirmwareBytes = async (fwFile: string, fileObj?: File | null, remote?: RemoteFirmware): Promise<Uint8Array> => {
    if (fileObj) return new Uint8Array(await fileObj.arrayBuffer());
    if (remote) return new Uint8Array(await downloadAsset(fetch, remote.asset));
    const res = await fetch(`${import.meta.env.BASE_URL}firmware/${fwFile}`);
    if (!res.ok) throw new Error(t('flasher.error_fetch_firmware', 'Failed to fetch firmware file'));
    return new Uint8Array(await res.arrayBuffer());
  };

  const githubErrorText = (e: unknown): string => {
    if (e instanceof GithubReleaseError) {
      if (e.code === 'rate_limit') return t('flasher.error_github_rate_limit', 'GitHub request limit reached: try again later, or use the bundled image or a file from disk.');
      if (e.code === 'no_release' || e.code === 'no_images') return t('flasher.error_github_no_release', 'The newest GitHub release has no firmware image.');
      if (e.code === 'network') return t('flasher.error_github_download_blocked', 'The browser could not download this file from GitHub (release files are served from a host that does not allow downloads from a web page). Download it from the release page, then pick it with Browse together with its .manifest.json, or use the bundled image.');
    }
    return t('flasher.error_fetch_firmware', 'Failed to fetch firmware file');
  };

  // One transfer at a time: the place is taken before anything is downloaded or asked, so a second click starts nothing.
  const exclusively = async (work: () => Promise<void>) => {
    if (!flasher.reserve()) return;
    setPreparing(true);
    try {
      await work();
    } finally {
      flasher.release();
      setPreparing(false);
    }
  };
  const handleStartCanOta = (...args: Parameters<typeof runCanOta>) => { void exclusively(() => runCanOta(...args)); };
  const handleReadback = () => { void exclusively(runReadback); };

  // Start REAL CAN-OTA update (main board or expansion slave)
  const runCanOta = async (
    target: 'main' | 'slave',
    fwFile: string,
    fileObj: File | null | undefined,
    remote: RemoteFirmware | undefined,
    opts: { triggerBootloader: boolean; eraseFram: boolean; allowDowngrade: boolean; refuseKeyMismatch?: boolean; imageHeaderPolicy?: HeaderPolicy },
    manifestFile?: File | null,
    recordFile?: File | null,
    orderFile?: File | null
  ) => {
    if (!serialCan.isConnected) {
      alert(t('flasher.alert_connect_first', 'Please connect to the USB-CAN adapter first using the top header.'));
      return;
    }
    const fileName = fileObj ? fileObj.name : fwFile;
    flasher.setFlasherState(prev => ({ ...prev, selectedFile: fileName, log: [] }));

    let data: Uint8Array;
    try {
      data = await loadFirmwareBytes(fwFile, fileObj, remote);
    } catch (e: any) {
      flasher.setFlasherState(prev => ({ ...prev, log: [...prev.log, t('flasher.log_could_not_read', 'ERROR: could not read firmware file: {{message}}', { message: remote ? githubErrorText(e) : e.message })] }));
      return;
    }

    const refuse = (message: string) => {
      flasher.setFlasherState(prev => ({ ...prev, mode: 'idle', statusText: t('flasher.status_update_failed', 'Update failed'), log: [...prev.log, t('flasher.log_error_prefix', 'ERROR: {{message}}', { message })] }));
    };

    // Only an application image of the chosen board goes out: a bootloader, a text file or the other board's image is refused before any frame is sent.
    const problem = validateImage(data, target);
    if (problem) {
      const imageErrors: Record<string, string> = {
        empty: t('flasher.err_empty_file', 'Firmware file is empty'),
        too_large: t('flasher.err_exceeds_app_slot', 'Firmware exceeds the {{max}} byte application slot', { max: target === 'slave' ? SLAVE_APP_MAX_SIZE : APP_MAX_SIZE }),
        too_small: t('flasher.err_image_too_small', 'The file is too small to contain a vector table.'),
        bad_stack: t('flasher.err_image_bad_stack', 'The first word of the file is not a valid initial stack pointer for this chip: this is not a firmware image.'),
        bad_reset: t('flasher.err_image_bad_reset', 'The reset handler does not point inside the application slot of this board: this looks like a bootloader, or an image for the other board.'),
      };
      refuse(imageErrors[problem]);
      return;
    }

    // The header inside the image (when it has one): the board it is for, its version, its length and its CRC-32, read before anything is sent. An image without it follows the
    // switch of the page (warn by default); a header that is there is always checked and a bad one is always refused.
    {
      const boardHardware = target === 'slave' ? SLAVE_HARDWARE_ID : THIS_HARDWARE_ID;
      const header = inspectImage(data, opts.imageHeaderPolicy, boardHardware, versionPartsFromName(fileName));
      if (!header.accepted) {
        const reasons: Record<string, string> = {
          short: t('flasher.image_header_reason_short', 'the file is too short to hold it'),
          bad_magic: t('flasher.image_header_reason_bad_magic', 'the marker is wrong'),
          bad_version: t('flasher.image_header_reason_bad_version', 'its header version is unknown'),
          bad_size: t('flasher.image_header_reason_bad_size', 'its size field is wrong'),
          bad_header_crc: t('flasher.image_header_reason_bad_header_crc', 'the CRC-32 of the header does not match'),
          bad_length: t('flasher.image_header_reason_bad_length', 'the length it states is not the length of the file'),
          bad_payload_crc: t('flasher.image_header_reason_bad_payload_crc', 'the CRC-32 of the image does not match'),
          bad_flags: t('flasher.image_header_reason_bad_flags', 'the flags are not those of a header inside the image'),
          not_sealed: t('flasher.image_header_reason_not_sealed', 'the header was never sealed after the build'),
        };
        if (header.reason === 'stamped_file') refuse(t('flasher.image_header_stamped', '{{name}} is a stamped file (a header in front of the binary), not an image to flash. Choose the .bin file. Nothing was sent.', { name: fileName }));
        else if (header.reason === 'header_required') refuse(t('flasher.image_header_required', '{{name}} has no header inside the image, and the "image header" setting requires one. Nothing was sent.', { name: fileName }));
        else if (header.reason === 'wrong_hardware') refuse(t('flasher.image_header_hardware', '{{name}} is built for hardware {{image}}, not for {{board}}. Nothing was sent.', { name: fileName, image: hex32(header.info!.hardwareId), board: hex32(boardHardware) }));
        else if (header.reason === 'wrong_version') refuse(t('flasher.image_header_version', '{{name}} states version {{image}} in its header but {{expected}} in its name. Nothing was sent.', { name: fileName, image: headerVersionText(header.info!), expected: (versionPartsFromName(fileName) ?? []).join('.') }));
        else refuse(t('flasher.image_header_bad', '{{name}}: the header inside the image is not valid ({{reason}}). Nothing was sent.', { name: fileName, reason: reasons[header.reason.replace(/^header_/, '')] ?? header.reason }));
        return;
      }
      if (header.info) {
        flasher.appendLog(t('flasher.image_header_ok', 'Image header: hardware {{hw}}, version {{version}}, {{length}} bytes, CRC-32 checked.', { hw: hex32(header.info.hardwareId), version: headerVersionText(header.info), length: header.info.payloadLength }));
      } else if (header.warn) {
        flasher.appendLog(t('flasher.image_header_none', 'Warning: this image has no header inside it (an older image), so its hardware and version could not be checked.'));
      }
    }

    let manifest: FirmwareManifest | null = null;
    if (fileObj && manifestFile) {
      try {
        const text = (await manifestFile.text()).replace(/^\uFEFF/, '');
        JSON.parse(text);
        manifest = readPublishedManifest(text);
      } catch (e) {
        refuse(e instanceof UnreadablePublishedFile ? unreadableText(manifestFile.name) : t('flasher.err_manifest_unreadable', 'The selected manifest is not valid JSON.'));
        return;
      }
    } else if (!fileObj) {
      try {
        manifest = await tryFetchManifest(fileName, remote);
      } catch (e: any) {
        refuse(e.message);
        return;
      }
    }
    // An image of the release must match the digests the release publishes for it (its .sha256 file and the digest GitHub lists).
    if (remote && !fileObj) {
      let sidecarText: string | null = null;
      if (remote.sha256) {
        try { sidecarText = await downloadAssetText(fetch, remote.sha256); } catch { refuse(t('flasher.err_manifest_download', 'The manifest of this image could not be downloaded from the GitHub release.')); return; }
      }
      try {
        requireReadableSidecar(sidecarText);
      } catch {
        refuse(unreadableText(`${fileName}.sha256`));
        return;
      }
      const expected = digestMismatch(await computeSha256Hex(data.slice().buffer as ArrayBuffer), sidecarText, remote.asset.digest);
      if (expected) {
        refuse(t('flasher.err_release_digest', 'The downloaded image does not match the sha256 published by the release ({{expected}}).', { expected }));
        return;
      }
    }
    const sidecarProblem = checkSidecar(manifest, target);
    if (sidecarProblem) {
      refuse(sidecarProblem.code === 'malformed_signature'
        ? t('flasher.err_manifest_signature_malformed', 'The manifest has an hmac_sha256 that is not 64 hexadecimal characters.')
        : t('flasher.err_manifest_wrong_target', 'The manifest is for another board: it declares {{got}} and this update needs {{want}}.', { got: sidecarProblem.got, want: sidecarProblem.want }));
      return;
    }
    // The release signature (Ed25519, checked here with the browser's own Web Crypto) says the maintainer published this exact file; the
    // bundled image and an image of a GitHub release have one when the release was signed. An invalid one stops the update; a missing one
    // is only said in the log, because the images published before the signature existed have none.
    if (!fileObj) {
      let signatureText: string | null = null;
      try {
        if (remote) {
          if (remote.signature) signatureText = await downloadAssetText(fetch, remote.signature);
        } else {
          const res = await fetch(`${import.meta.env.BASE_URL}firmware/${fileName}.sig`);
          const type = res.headers.get('content-type') ?? '';
          if (res.ok && !type.includes('text/html')) signatureText = await res.text();
        }
      } catch {
        signatureText = null;
      }
      const state = await checkReleaseSignature(fileName, data, signatureText);
      if (state === 'invalid') {
        refuse(t('flasher.err_release_signature', 'The release signature of this image is not valid: the file was changed or was not published by the maintainer. Nothing was sent to the board.'));
        return;
      }
      const decision = unsignedDecision(state, requireSignature, allowUnsigned);
      if (decision === 'refuse_required') {
        refuse(t('flasher.err_release_signature_required', 'This image has no verified release signature and the setting that requires one is on. Nothing was sent to the board.'));
        return;
      }
      if (decision === 'refuse_not_allowed') {
        refuse(t('flasher.err_release_signature_not_allowed', 'This image has no verified release signature, and going on without one is not allowed (the setting is off). Nothing was sent to the board.'));
        return;
      }
      if (decision === 'confirm') {
        // Going on without a release signature needs the person's explicit yes, naming the file and its hash; the answer is written to the log either way.
        const sha256 = await computeSha256Hex(data.slice().buffer as ArrayBuffer);
        flasher.appendLog(t('flasher.log_unsigned_warning', 'WARNING: the image {{name}} (sha256 {{sha256}}) has no verified release signature.', { name: fileName, sha256 }));
        if (!(await confirm('unsigned_image', { params: { name: fileName, sha256 } }))) {
          flasher.setFlasherState(prev => ({ ...prev, mode: 'idle', statusText: t('flasher.status_update_failed', 'Update failed'), log: [...prev.log, t('flasher.log_unsigned_declined', 'Cancelled: the image {{name}} (sha256 {{sha256}}) has no verified release signature and the confirmation was declined. Nothing was sent to the board.', { name: fileName, sha256 })] }));
          return;
        }
        flasher.appendLog(t('flasher.log_unsigned_confirmed', 'CONFIRMED by the person at this page: the image {{name}} (sha256 {{sha256}}) is sent to the board without a verified release signature.', { name: fileName, sha256 }));
      }
      flasher.appendLog(state === 'signed'
        ? t('flasher.log_release_signature_ok', 'Release signature verified: this exact file was published by the maintainer.')
        : t('flasher.log_release_signature_none', 'This image has no release signature to check (or this browser cannot check it); the board still verifies its own signature.'));
    }
    // No invented version: a wrong one stored in the board would make every later update look like a rollback.
    const version = resolveVersion(manifest, fileName);
    if (!version) {
      refuse(t('flasher.err_version_unknown', 'The version of this image is unknown: add a manifest with a version, or keep the version in the file name (for example _v0.3.3.bin).'));
      return;
    }
    const reportMajor = version.major, reportMinor = version.minor, reportPatch = version.patch;
    // Compared with what the board reported, if it was queried and is the board being updated; the patch counts only when both sides carry one.
    const installed = target === 'slave'
      ? (slaveVersion && slaveVersion.hardwareId === SLAVE_HARDWARE_ID ? installedVersion(slaveVersion) : null)
      : (boardVersion && boardVersion.hardwareId === THIS_HARDWARE_ID ? installedVersion(boardVersion) : null);
    if (installed) {
      const order = compareVersions(installed, version);
      const params = { installed: formatVersion(installed), image: formatVersion(version) };
      flasher.appendLog(order < 0
        ? t('flasher.log_image_older', 'The image ({{image}}) is older than the installed firmware ({{installed}}): the bootloader refuses it unless a downgrade is authorized.', params)
        : order === 0
          ? t('flasher.log_image_same', 'The image ({{image}}) has the same version as the installed firmware ({{installed}}).', params)
          : t('flasher.log_image_newer', 'The image ({{image}}) is newer than the installed firmware ({{installed}}).', params));
    }
    if (manifest?.versionMajor !== undefined) {
      flasher.appendLog(t('flasher.log_manifest_found', 'Manifest found: reporting declared version {{version}} to the bootloader.', { version: manifest.version }));
    }
    // The signature is published by the URTC build next to the image; this
    // app holds no key. Only an image WITHOUT a published signature (a
    // self-built file picked from disk, for a bench board) asks for a key,
    // kept in this function's memory for this one flash and never stored.
    // The Ed25519 record published next to the image: the bootloader of the main board verifies it, and for the expansion slave the main board verifies it and
    // confirms the image. With a record there is no key to ask for: the slave bootloader holds none and the main one only holds public keys.
    let record: Uint8Array | null = null;
    try {
      record = await tryFetchRecord(fileName, remote, fileObj ? recordFile : null);
    } catch (e: any) {
      refuse(e.message);
      return;
    }
    if (target === 'slave' && !record) {
      refuse(t('flasher.err_no_record', 'This image has no signature record (<image>.imgsig): the bootloader installs nothing without one. Nothing was sent to the board.'));
      return;
    }
    let downgradeOrder: Uint8Array | null = null;
    if (opts.allowDowngrade && target === 'main') {
      try {
        // a file picked from disk has only what was picked with it
        downgradeOrder = fileObj && !orderFile ? null : await tryFetchDowngradeOrder(fileName, remote, fileObj ? orderFile : null);
      } catch (e: any) {
        refuse(e.message);
        return;
      }
    }
    // An image of the PUBLIC development key proves nothing about who made it: the person is asked whatever carries the signature (the record next to the image,
    // the value of an older manifest, or the record of the slave image).
    if (signedWithDevKey(manifest?.signingKeyKind)) {
      flasher.appendLog(t('flasher.log_dev_key_warning', 'NOTE: signed with the PUBLIC development key - only boards whose bootloader was built with that same key accept it.'));
      if (!(await confirm('dev_key'))) {
        flasher.setFlasherState(prev => ({ ...prev, mode: 'idle', statusText: t('flasher.status_update_failed', 'Update failed'), log: [...prev.log, t('flasher.log_dev_key_declined', 'Cancelled: the image is signed with the public development key and the confirmation was declined.')] }));
        return;
      }
    }
    let runtimeKey: string | null = null;
    if (!manifest?.hmacSha256 && !record) {
      runtimeKey = window.prompt(t('flasher.prompt_signing_key', 'This image has no signature record (<image>.imgsig) and no published signature. The current bootloaders install only an image with a record. Only a bench board with a bootloader of the earlier generation takes a key instead: enter its {{board}} HMAC signing key (64 hex characters), or cancel. It is not stored.', { board: target === 'slave' ? 'slave' : 'master' }));
    }
    let signature: Uint8Array = new Uint8Array(0);
    try {
      const resolved = target === 'slave' || (record && !manifest?.hmacSha256) ? null : await resolveSignature(data, manifest, runtimeKey);
      if (resolved) signature = resolved.signature;
      if (!resolved) {
        flasher.appendLog(t('flasher.log_record_found', 'Using the signature record published with the image; the bootloader verifies it.'));
      } else if (resolved.source === 'manifest') {
        flasher.appendLog(t('flasher.log_signature_from_manifest', 'Using the signature published in the manifest (key: {{kind}}).', { kind: resolved.keyKind ?? 'unknown' }));
      } else {
        flasher.appendLog(t('flasher.log_signature_runtime_key', 'Signed locally with the key entered for this flash.'));
      }
    } catch (e: any) {
      flasher.setFlasherState(prev => ({ ...prev, mode: 'idle', statusText: t('flasher.status_update_failed', 'Update failed'), log: [...prev.log, t('flasher.log_error_prefix', 'ERROR: {{message}}', { message: e.message })] }));
      return;
    }

    try {
      if (target === 'slave') {
        await flasher.flashSlave(data, { triggerBootloader: opts.triggerBootloader, reportMajor, reportMinor, reportPatch, record: record as Uint8Array });
      } else {
        await flasher.flashMain(data, { ...opts, reportMajor, reportMinor, reportPatch, signature, record, signingKeyId: manifest?.signingKeyId, downgradeOrder, downgradeOrderName: `${fileName}${DOWNGRADE_SUFFIX}` });
        handleResetSplash();
      }
    } catch (e: any) {
      flasher.setFlasherState(prev => ({ ...prev, mode: 'idle', statusText: t('flasher.status_update_failed', 'Update failed'), log: [...prev.log, t('flasher.log_error_prefix', 'ERROR: {{message}}', { message: e.message })] }));
    }
  };

  const handleCancelFlash = () => {
    flasher.cancel();
  };

  // Backup / readback the main board's currently installed firmware over CAN
  const runReadback = async () => {
    if (!serialCan.isConnected) {
      alert(t('flasher.alert_connect_first', 'Please connect to the USB-CAN adapter first using the top header.'));
      return;
    }
    flasher.setFlasherState(prev => ({ ...prev, mode: 'receiving', progress: 0, statusText: t('flasher.status_reading_back', 'Reading back main slot over CAN...'), log: [t('flasher.log_starting_readback', 'Starting flash readback (0x7FE/0x7FF)...')] }));
    try {
      const data = await flasher.readBack((pct) => {
        flasher.setFlasherState(prev => ({ ...prev, progress: pct }));
      });
      const suggestedName = `URTC_readback_${new Date().toISOString().replace(/[:.]/g, '-')}.bin`;

      // File System Access API (same Chromium-only browser family already
      // required for Web Serial, so no extra compatibility cost) lets the
      // user pick where to save, closer to the desktop Flasher's native
      // "Save As..." dialog. Falls back to the existing <a download> Blob
      // approach (straight to the Downloads folder) when unavailable - e.g.
      // an insecure context, or a browser build without the picker.
      if ('showSaveFilePicker' in window) {
        try {
          // @ts-ignore - showSaveFilePicker isn't in the default TS DOM lib
          const handle = await window.showSaveFilePicker({
            suggestedName,
            types: [{ description: 'Firmware binary', accept: { 'application/octet-stream': ['.bin'] } }]
          });
          const writable = await handle.createWritable();
          await writable.write(data);
          await writable.close();
        } catch (pickerErr: any) {
          if (pickerErr?.name === 'AbortError') {
            // User cancelled the save dialog - the readback itself already
            // succeeded, so report that instead of treating this as a failure.
            flasher.setFlasherState(prev => ({ ...prev, mode: 'idle', progress: 100, statusText: t('flasher.status_readback_cancelled', 'Readback complete ({{bytes}} bytes) but the save dialog was cancelled.', { bytes: data.length }), log: [...prev.log, t('flasher.log_readback_save_cancelled', 'Save dialog cancelled - data was not written to disk.')] }));
            return;
          }
          throw pickerErr;
        }
      } else {
        downloadBlob(new Blob([data.buffer as ArrayBuffer], { type: 'application/octet-stream' }), suggestedName);
      }
      flasher.setFlasherState(prev => ({ ...prev, mode: 'idle', progress: 100, statusText: t('flasher.status_readback_complete', 'Readback complete: {{bytes}} bytes saved.', { bytes: data.length }), log: [...prev.log, t('flasher.log_readback_success', 'Readback SUCCESS: {{bytes}} bytes.', { bytes: data.length })] }));
    } catch (e: any) {
      flasher.setFlasherState(prev => ({ ...prev, mode: 'idle', statusText: t('flasher.status_readback_failed', 'Readback failed'), log: [...prev.log, t('flasher.log_error_prefix', 'ERROR: {{message}}', { message: e.message })] }));
    }
  };

  // SWD/JTAG full-chip programming needs to spawn STM32CubeProgrammer/pyOCD as a
  // local subprocess against the ST-Link probe - Web Serial has no such capability,
  // and there is no browser API that can drive an SWD probe directly. This is a
  // structural limitation of running in a browser, not a missing feature - use the
  // URTC Flasher desktop tool (same repo family) for SWD/JTAG programming.
  const handleStartSwdFlash = (fwFile: string, fileObj?: File | null, bootloaderFile?: string, bootloaderObj?: File | null) => {
    const appName = fileObj ? fileObj.name : fwFile;
    const bootName = bootloaderObj ? bootloaderObj.name : (bootloaderFile || BUNDLED_FIRMWARE.mainBootloader);

    flasher.setFlasherState(prev => ({
      ...prev,
      mode: 'idle',
      progress: 0,
      selectedFile: appName,
      statusText: t('flasher.status_swd_not_possible', 'SWD/JTAG requires a local tool - not possible from a browser'),
      log: [
        t('flasher.log_swd_not_available', '[Not available] Web Serial cannot drive an SWD/JTAG probe - there is no browser API for it, so this is a structural limitation, not a missing feature.'),
        t('flasher.log_swd_use_desktop', 'Use the URTC Flasher desktop tool instead: it shells out to STM32CubeProgrammer or pyOCD to flash {{boot}} at 0x08000000 and {{app}} at 0x08008000.', { boot: bootName, app: appName })
      ]
    }));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans flex flex-col">
      
      <ConfirmDialog />

      {/* Header */}
      <Header
        hardwareState={hardwareState}
        activeToolName={activeTool.name}
        firmwareVersion={firmwareVersion}
        onSetFirmwareVersion={handleSetFirmwareVersion}
        isConnected={serialCan.isConnected}
        onConnect={serialCan.connect}
        connecting={serialCan.isConnecting}
        onDisconnect={handleDisconnect}
        onStopAll={() => { void handleStopAll(); }}
        onOpenHeads={() => setHeadsOpen(true)}
        headsSummary={nodePicker.snapshot.mode === 'multi' ? (nodePicker.snapshot.selected !== null ? t('nodes.bus_selected', { node: nodePicker.snapshot.selected }) : t('nodes.bus_found', { count: nodePicker.snapshot.count })) : undefined}
        portName={serialCan.portName}
        bitrateChoice={serialCan.bitrateChoice}
        onBitrateChange={serialCan.setBitrateChoice}
        pwa={pwa}
      />
      <NodePickerDialog open={headsOpen} onClose={() => setHeadsOpen(false)} picker={nodePicker} />

      {stopAllFailed && (
        <div className="max-w-[1400px] w-full mx-auto px-2 md:px-4 pt-2" role="alert" data-testid="stop-all-failed">
          <p className="px-3 py-2 rounded-lg bg-red-950/80 text-red-200 border border-red-800/80 text-xs font-medium">
            {t('toolcatalog.real_off_not_sent', 'The off frame could not be sent. Nothing confirms that the tool is off: the firmware cuts it by its own timeout, and the physical stop is the safe way.')}
          </p>
        </div>
      )}

      {busRates !== null && (
        <div className="max-w-[1400px] w-full mx-auto px-2 md:px-4 pt-2" data-testid="bus-rate-declared">
          <p className="text-[11px] text-slate-400">
            {busRates.length > 0 ? t('bushealth.rate_declared', { rate: busRates.map(rateText).join(' / ') }) : t('bushealth.rate_not_declared')}
          </p>
        </div>
      )}

      {busHealth.length > 0 && (
        <div className="max-w-[1400px] w-full mx-auto px-2 md:px-4 pt-3" role="alert" data-testid="bus-health-warning">
          <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-red-950/80 text-red-200 border border-red-800/80 text-xs font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <ul className="space-y-1">
              {busHealth.map((code) => <li key={code}>{t(`bushealth.${code}`, code)}</li>)}
            </ul>
          </div>
        </div>
      )}

      {/* Bench-tool notice - only in the build published on GitHub Pages (VITE_BENCH_NOTICE=1). */}
      {import.meta.env.VITE_BENCH_NOTICE === '1' && (
        <div className="max-w-[1400px] w-full mx-auto px-2 md:px-4 pt-3" role="note">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-950/80 text-amber-300 border border-amber-800/80 text-xs font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{t('app.bench_notice', 'Bench tool - firmware images are signed with the public development key, which anyone can use. Do not rely on this page as a source of trusted firmware for a machine in service.')}</span>
          </div>
        </div>
      )}

      {/* Unsupported-browser banner - shown up front, before any connect
          attempt, so a Firefox/Safari visitor isn't left guessing why the
          Connect button in the Header does nothing useful. Not dismissible
          (unlike the send-failure banner below): the underlying condition
          can't change without a full page reload in a different browser. */}
      {isWebSerialUnsupported && (
        <div className="max-w-[1400px] w-full mx-auto px-2 md:px-4 pt-3">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-950/80 text-amber-300 border border-amber-800/80 text-xs font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{t('app.browser_unsupported_banner', "This browser does not support the Web Serial API - connecting to real hardware is not possible here. Please switch to Chrome or Edge.")}</span>
          </div>
        </div>
      )}

      {/* CAN send failure banner - covers every sendFrame() call across the
          app (tester tool panels, keepalive loops, flasher, etc.), most of
          which are fire-and-forget and would otherwise fail silently with
          nothing but a console trace. Placed above the tab content so it's
          visible no matter which tab was active when the send failed. */}
      {servedNewer && (
        <div className="max-w-[1400px] w-full mx-auto px-2 md:px-4 pt-3">
          <div role="status" className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-sky-950/80 text-sky-200 border border-sky-800/80 text-xs font-medium">
            <span className="min-w-0">{t('selfupdate.new_available', 'A newer version of the Studio is being served ({{served}}; this page is {{built}}). Nothing reloads by itself: reload when no flash or bench session is running.', { served: servedNewer, built: __APP_VERSION__ })}</span>
            <span className="flex items-center gap-2 shrink-0">
              <button onClick={() => window.location.reload()} className="px-2 py-1 rounded bg-sky-800 hover:bg-sky-700 text-sky-50">{t('selfupdate.reload', 'Reload')}</button>
              <button onClick={() => setServedNewer(null)} className="text-sky-300 hover:text-sky-100" title={t('app.dismiss', 'Dismiss')}><X className="w-4 h-4" /></button>
            </span>
          </div>
        </div>
      )}
      {serialCan.sendError && (
        <div className="max-w-[1400px] w-full mx-auto px-2 md:px-4 pt-3">
          <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-red-950/80 text-red-400 border border-red-800/80 text-xs font-medium">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="truncate">{serialCan.sendError}</span>
            </div>
            <button
              onClick={serialCan.clearSendError}
              className="text-red-300 hover:text-red-100 shrink-0"
              title={t('app.dismiss', 'Dismiss')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Layout Area */}
      <div className="flex flex-1 max-w-[1400px] w-full mx-auto">
        {/* Left Sidebar Navigation */}
        <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

        {/* Main Workspace */}
        <main className="flex-1 p-2 md:p-4 space-y-4 pb-8 min-w-0">
                    <ErrorBoundary key={activeTab}>
          {(activeTab === 'control' || activeTab === 'oled' || activeTab === 'thermal') && (
            <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-sky-950/60 text-sky-300 border border-sky-800/70 text-xs font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{serialCan.isConnected && activeTab === 'control'
                ? t('app.simulator_notice_real_send', 'Simulator, real bus: this tab models a board, and only the button that says it sends to the real board puts one frame on the bus, and only after you confirm that frame.')
                : serialCan.isConnected
                ? t('app.simulator_notice_connected', 'Simulator: this tab models a board and sends nothing to the bus. What it shows is not what the connected board reports; use Tester Studio and Flasher Studio for the real board.')
                : t('app.simulator_notice', 'Simulator: this tab models a board and sends nothing to the bus. Connect a USB-CAN adapter to work with the real board in Tester Studio and Flasher Studio.')}</span>
            </div>
          )}

          {/* TAB 1: Tool Matrix & Live Control */}
          {activeTab === 'control' && (
          <div className="space-y-4">
            <ToolCatalog
              selectedToolId={activeToolId}
              onSelectTool={handleSelectToolFromCatalog}
              setpoint={setpoints[activeToolId] ?? activeTool.defaultSetpoint}
              onSetpointChange={handleSetpointChange}
              liveReading={liveReadings[activeToolId] ?? activeTool.defaultSetpoint}
              hardwareState={hardwareState}
              onSaveToFram={handleSaveToFram}
              firmwareVersion={firmwareVersion}
              onSwitchToFirmware11={() => handleSetFirmwareVersion('0.1.0')}
              realSend={{
                connected: serialCan.isConnected,
                enabled: realSendEnabled,
                onEnabledChange: handleRealSendEnabled,
                onSend: () => { void handleRealSetpointSend(); },
                message: realSendMessage,
                canHold: canHoldTool(activeToolId),
                holding: controlSession.holding,
                holdSeconds,
                onHoldSecondsChange: handleHoldSecondsChange,
                onHold: () => { void handleRealHold(); },
                onStop: () => { void handleRealStop(); },
              }}
            />

            {/* Compact OLED & Hardware Quick-Peek */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-900">
              <OledDisplay
                activeTool={activeTool}
                setpoint={setpoints[activeToolId] ?? activeTool.defaultSetpoint}
                liveReading={liveReadings[activeToolId] ?? activeTool.defaultSetpoint}
                hardwareState={hardwareState}
                invalidToolId={isInvalidToolId}
                onResetSplash={handleResetSplash}
                firmwareVersion={firmwareVersion}
              />

              <HardwarePanel
                hardwareState={hardwareState}
                onJumperToggle={handleJumperToggle}
                onSetFreeConfigId={(id) => setHardwareState(prev => ({ ...prev, freeConfigFramId: id }))}
                onToggleFault={() => setHardwareState(prev => ({ ...prev, systemError: !prev.systemError }))}
                onLedOverride={(r, g, b) => {
                  setHardwareState(prev => ({
                    ...prev,
                    ledMode: 'override',
                    ledOverrideColor: { r, g, b },
                    ledOverrideExpires: Date.now() + 10000
                  }));
                }}
                onResetLedAuto={() => setHardwareState(prev => ({ ...prev, ledMode: 'auto' }))}
                onSetRingBrightness={(val) => setHardwareState(prev => ({ ...prev, ringLedBrightness: val }))}
                onSetExpansionBoard={(board: ExpansionBoardType) => setHardwareState(prev => ({ ...prev, expansionBoard: board }))}
                activeToolName={activeTool.name}
                firmwareVersion={firmwareVersion}
              />
            </div>
          </div>
        )}

        {/* TAB 2: OLED & Hardware Monitor */}
        {activeTab === 'oled' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-12 xl:col-span-6">
                <OledDisplay
                  activeTool={activeTool}
                  setpoint={setpoints[activeToolId] ?? activeTool.defaultSetpoint}
                  liveReading={liveReadings[activeToolId] ?? activeTool.defaultSetpoint}
                  hardwareState={hardwareState}
                  invalidToolId={isInvalidToolId}
                  onResetSplash={handleResetSplash}
                  firmwareVersion={firmwareVersion}
                />
              </div>

              <div className="lg:col-span-6">
                <HardwarePanel
                  hardwareState={hardwareState}
                  onJumperToggle={handleJumperToggle}
                  onSetFreeConfigId={(id) => setHardwareState(prev => ({ ...prev, freeConfigFramId: id }))}
                  onToggleFault={() => setHardwareState(prev => ({ ...prev, systemError: !prev.systemError }))}
                  onLedOverride={(r, g, b) => {
                    setHardwareState(prev => ({
                      ...prev,
                      ledMode: 'override',
                      ledOverrideColor: { r, g, b },
                      ledOverrideExpires: Date.now() + 10000
                    }));
                  }}
                  onResetLedAuto={() => setHardwareState(prev => ({ ...prev, ledMode: 'auto' }))}
                  onSetRingBrightness={(val) => setHardwareState(prev => ({ ...prev, ringLedBrightness: val }))}
                  onSetExpansionBoard={(board: ExpansionBoardType) => setHardwareState(prev => ({ ...prev, expansionBoard: board }))}
                  activeToolName={activeTool.name}
                  firmwareVersion={firmwareVersion}
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: CAN Bus Protocol Analyzer */}
        {activeTab === 'can' && (
          <Suspense fallback={tabFallback}>
          <CanBusAnalyzer
            canFrames={canFrames}
            isConnected={serialCan.isConnected}
            onSendCustomFrame={handleSendCustomFrame}
            onClearLog={() => setCanFrames([])}
            onTriggerPreset={handleTriggerPreset}
            replay={traceReplay}
            busRate={serialCan.isConnected ? /\(([^)]*bit\/s)\)/.exec(serialCan.portName)?.[1] : undefined}
          />
          </Suspense>
        )}

        {/* TAB 4: Firmware OTA / Flasher Studio */}
        {activeTab === 'flasher' && (
          <Suspense fallback={tabFallback}>
          <FlasherStudio
            onStartCanOta={handleStartCanOta}
            onStartSwdFlash={handleStartSwdFlash}
            onReadback={handleReadback}
            onCancel={handleCancelFlash}
            flasherState={flasher.flasherState}
            preparing={preparing}
            isConnected={serialCan.isConnected}
            boardVersion={boardVersion}
            onQueryVersion={handleQueryVersion}
            slaveVersion={slaveVersion}
            onQuerySlaveVersion={handleQuerySlaveVersion}
            slaveAppVersion={slaveAppVersion}
            onQuerySlaveApp={handleQuerySlaveApp}
            errorCounters={flasher.errorCounters}
            onQueryErrorCounters={flasher.queryErrorCounters}
            onSendFrame={serialCan.sendFrame}
            onRequest={serialCan.request}
            requireSignature={requireSignature}
            onRequireSignatureChange={handleRequireSignature}
            allowUnsigned={allowUnsigned}
            onAllowUnsignedChange={handleAllowUnsigned}
          />
          </Suspense>
        )}

        {/* TAB 5: Thermal IR Inspection */}
        {activeTab === 'thermal' && (
          <Suspense fallback={tabFallback}><ThermalCameraViewer /></Suspense>
        )}

        {/* TAB 6: BOM & Hardware Pinouts */}
        {activeTab === 'specs' && (
          <Suspense fallback={tabFallback}><SpecsAndBomViewer /></Suspense>
        )}

        {/* TAB 7: Tester Studio */}
        {activeTab === 'tester' && (
          <Suspense fallback={tabFallback}>
          <TesterStudio
            updateInProgress={['erasing', 'receiving', 'verifying', 'flashing'].includes(flasher.flasherState.mode)}
            boardStatus={boardStatus}
            canFrames={canFrames}
            isConnected={serialCan.isConnected}
            onSendFrame={serialCan.sendFrame}
            onWaitForFrame={serialCan.waitForFrame}
            onRequest={serialCan.request}
            onFlushFrames={serialCan.flushFrames}
            subscribe={serialCan.subscribe}
            subscribeAll={serialCan.subscribeAll}
          />
          </Suspense>
        )}
          </ErrorBoundary>
      </main>
      </div>
    </div>
  );
}
