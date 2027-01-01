// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { registerSafeOff } from '../../lib/safeOff';
import { confirmedOff } from '../../lib/adapterRefusals';
import { useTranslation } from 'react-i18next';
import { Section, Field, inputCls, btnCls, btnPrimaryCls, safeInt } from './shared';
import { ToolCtx } from './ToolPanels';
import { useConfirmAction } from '../../hooks/useConfirmAction';
import { downloadBlob } from '../../lib/download';
import { ESTOP_TIMEOUT_MAX_MS, ESTOP_TIMEOUT_MIN_MS, FEATURES_QUERY_ESTOP_IN_FORCE, FEATURES_QUERY_ESTOP_STORED, FEATURES_QUERY_EXTENDED, FEATURE_EXT_ALLOW_UPDATE_ACTIVE_ACTUATOR, FEATURE_EXT_WATCHDOG_HOST_ONLY, estopTimeoutValid, estopTimeoutWrite, featuresWriteFor, parseEstopTimeoutAnswer, parseFeaturesAnswer } from '../../lib/featuresMap';
import { CLEAR_RESULT_KEYS, ERROR_REASON_KEYS, clearErrorCommand, clearErrorNeedsConfirmation, parseClearErrorAnswer } from '../../lib/clearError';
import { EVIDENCE_KINDS, EVIDENCE_OUTCOMES, EvidenceEntry, evidenceCsv, evidenceRow, parseEvidenceFile, selectEvidence, signatureView, summarizeEvidence } from '../../lib/evidenceHistory';
import { TRUST_FILE_MAX_BYTES, exportTrustFile, formatTrustStore, importTrustFile, loadTrustText, mergeTrustStore, parseTrustStore, saveTrustText } from '../../lib/trustStore';
import { CAN_ID_SET_FEATURES, CAN_ID_FEATURES_RESP, CAN_ID_PID_CONFIG, CAN_ID_PID_STATE_RESP, CAN_ID_CLEAR_ERROR, CAN_ID_ACTIVE_TOOL_RESP, CAN_ID_MLX_VARIANT_RESP, MLX_SENSOR_VARIANTS } from '../../lib/canIds';
import { PID_ACTION_AUTOTUNE_ABORT, PID_ACTION_AUTOTUNE_START, PID_ACTION_QUERY, PID_ACTION_SET_GAINS, PID_STATE_KEYS, decodePidState, encodePidConfig } from '../../lib/pid';
import {
  BLACK_BOX_CHUNK_COUNT, BLACK_BOX_CHUNK_ID, BLACK_BOX_FRAMES_PER_CHUNK, BLACK_BOX_QUERY_ID, BlackBoxRecord,
  blackBoxChart, blackBoxCsv, blackBoxFromText, blackBoxJson, chunkRequest, joinFrames, parseBlackBox, triggerIndex,
} from '../../lib/blackBox';
import { CAN_ID_THERMAL_STATS_QUERY, CAN_ID_THERMAL_STATS_RESP, CLEAR_ERROR_MAX_TEMP_C } from '../../lib/generated/urtcCanIds';
import { parseThermalStats, thermalFaultTextKey } from '../../lib/thermalStats';
import { ThermalSample, addSample, faultsAdded, loadHistory, sampleOf, saveHistory, thermalHistoryChart, thermalHistoryCsv } from '../../lib/thermalHistory';
import { SimulatedRack, RACK_COMMAND_MIN_INTERVAL_MS, encodeSetPreheat, parseRackReply, unitKey } from '../../lib/rackSim';
import {
  THERMAL_CALIBRATED_CHUNK_ID, THERMAL_CALIBRATED_REQUEST_ID, THERMAL_FRAMES_PER_CHUNK, THERMAL_STATUS_ID, THERMAL_TRIGGER_ID,
  ThermalFrame, ThermalStatusError, assembleThermal, waitThermalReady, syntheticThermalFrame, thermalChunkCount, thermalRegionStats, thermalRgb,
} from '../../lib/thermalView';
import { retryUntil } from '../../lib/retryUntil';

// The second byte of the map: it starts with the switch that makes the communication watchdog count only frames of the host side (off by default).
const FEATURE_EXT_BITS: Array<[number, string]> = [[FEATURE_EXT_WATCHDOG_HOST_ONLY, 'feature_watchdog_host_only'], [FEATURE_EXT_ALLOW_UPDATE_ACTIVE_ACTUATOR, 'feature_allow_update_active_actuator']];
const FEATURE_BITS: Array<[number, string]> = [[1, 'feature_motion_ramps'], [2, 'feature_health_profile'], [4, 'feature_hsi_autotrim'], [8, 'feature_thermal_pid'], [16, 'feature_clear_error'], [32, 'feature_comms_watchdog'], [64, 'feature_magnet_release'], [128, 'feature_estop_follow']];

async function collectFrames(ctx: ToolCtx, requestId: number, data: number[], answerId: number, wanted: number, timeoutMs: number, description: string): Promise<number[][] | null> {
  const frames: number[][] = [];
  const unsubscribe = ctx.subscribe(answerId, f => { if (f.data.length === 8) frames.push(f.data); });
  try {
    await ctx.sendFrame(requestId, data, description);
    const deadline = Date.now() + timeoutMs;
    while (frames.length < wanted && Date.now() < deadline) await new Promise(r => setTimeout(r, 10));
  } finally { unsubscribe(); }
  return frames.length >= wanted ? frames.slice(0, wanted) : null;
}

// ---- Fault recorder (0x1A8 / 0x1A9) ----
const CHART_WIDTH = 480;
const CHART_HEIGHT = 170;

/** The temperature before the error: measured and setpoint, with a line where the error flag first shows. */
const BlackBoxChartView: React.FC<{ record: BlackBoxRecord }> = ({ record }) => {
  const { t } = useTranslation();
  const chart = blackBoxChart(record, CHART_WIDTH, CHART_HEIGHT);
  return (
    <div className="mt-3" data-testid="black-box-chart">
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-300 mb-1">
        <span className="text-slate-400">{t('testerextras.black_chart_title', 'Temperature before the error')}</span>
        <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5 bg-amber-400" />{t('testerextras.black_chart_current', 'Measured')}</span>
        <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5 bg-cyan-400" />{t('testerextras.black_chart_target', 'Setpoint')}</span>
        {chart.triggerX !== null && <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5 bg-red-500" />{t('testerextras.black_chart_trigger', 'Error flag')}</span>}
        <span className="text-slate-500">{t('testerextras.black_chart_span', '{{seconds}} s recorded', { seconds: (chart.spanMs / 1000).toFixed(1) })}</span>
      </div>
      <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} className="w-full max-w-xl bg-slate-950 border border-slate-800 rounded" role="img" aria-label={t('testerextras.black_chart_title', 'Temperature before the error')}>
        {chart.grid.map((g) => (
          <g key={g.y}>
            <line x1="8" x2={CHART_WIDTH - 8} y1={g.y} y2={g.y} stroke="#334155" strokeWidth="0.5" />
            <text x="10" y={g.y - 2} fontSize="8" fill="#64748b">{g.temperature}</text>
          </g>
        ))}
        <polyline points={chart.target} fill="none" stroke="#22d3ee" strokeWidth="1.2" strokeDasharray="4 2" />
        <polyline points={chart.current} fill="none" stroke="#fbbf24" strokeWidth="1.6" />
        {chart.triggerX !== null && <line x1={chart.triggerX} x2={chart.triggerX} y1="8" y2={CHART_HEIGHT - 8} stroke="#ef4444" strokeWidth="1" />}
      </svg>
    </div>
  );
};
const HISTORY_CHART_WIDTH = 480;
const HISTORY_CHART_HEIGHT = 150;
const POLL_SECONDS = [10, 30, 60, 300];

/** The hours of the heater and the faults of the board over the time the counters were read. */
const ThermalHistoryView: React.FC<{ history: ThermalSample[] }> = ({ history }) => {
  const { t } = useTranslation();
  const chart = thermalHistoryChart(history, HISTORY_CHART_WIDTH, HISTORY_CHART_HEIGHT);
  const title = t('testerextras.counters_chart_title', 'Thermal counters over time');
  return (
    <div className="mb-3" data-testid="thermal-history-chart">
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-300 mb-1">
        <span className="text-slate-400">{title}</span>
        <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5 bg-amber-400" />{t('testerextras.counters_chart_heater', 'Heater on (hours)')}</span>
        <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5 bg-red-500" />{t('testerextras.counters_chart_faults', 'Faults (0 to {{max}})', { max: chart.maxFaults })}</span>
        <span className="text-slate-500">{t('testerextras.counters_chart_span', '{{minutes}} min, {{count}} readings', { minutes: (chart.spanMs / 60000).toFixed(1), count: history.length })}</span>
        <span className="text-slate-500">{t('testerextras.counters_chart_added', '{{count}} faults added', { count: faultsAdded(history) })}</span>
      </div>
      <svg viewBox={`0 0 ${HISTORY_CHART_WIDTH} ${HISTORY_CHART_HEIGHT}`} className="w-full max-w-xl bg-slate-950 border border-slate-800 rounded" role="img" aria-label={title}>
        {chart.grid.map((g) => (
          <g key={g.y}>
            <line x1="8" x2={HISTORY_CHART_WIDTH - 8} y1={g.y} y2={g.y} stroke="#334155" strokeWidth="0.5" />
            <text x="10" y={g.y - 2} fontSize="8" fill="#64748b">{g.hours} h</text>
          </g>
        ))}
        {chart.faultMarks.map((x) => <line key={x} x1={x} x2={x} y1="8" y2={HISTORY_CHART_HEIGHT - 8} stroke="#ef4444" strokeWidth="0.6" strokeDasharray="2 2" />)}
        <polyline points={chart.faults} fill="none" stroke="#ef4444" strokeWidth="1.2" />
        <polyline points={chart.heater} fill="none" stroke="#fbbf24" strokeWidth="1.6" />
      </svg>
    </div>
  );
};

const BlackBoxPanelBody: React.FC<{ ctx: ToolCtx; systemError: boolean }> = ({ ctx, systemError }) => {
  const { t } = useTranslation();
  const [record, setRecord] = useState<BlackBoxRecord | null>(null);
  const [message, setMessage] = useState('');
  const [auto, setAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [counters, setCounters] = useState('');
  const [history, setHistory] = useState<ThermalSample[]>(() => loadHistory(typeof localStorage === 'undefined' ? undefined : localStorage));
  const [pollEvery, setPollEvery] = useState<number | null>(null);
  const wasError = useRef(false);
  const readingCounters = useRef(false);

  // The lifetime thermal counters (0x1AA / 0x1AB): one question, one answer of 8 bytes.
  const readCounters = async () => {
    if (!ctx.isConnected || readingCounters.current) return;
    readingCounters.current = true;
    try {
      await readCountersOnce();
    } finally {
      readingCounters.current = false;
    }
  };
  const readCountersOnce = async () => {
    const answer = await ctx.request(CAN_ID_THERMAL_STATS_QUERY, [], CAN_ID_THERMAL_STATS_RESP, 1000, 'Thermal counters');
    const stats = answer ? parseThermalStats(answer.data) : null;
    if (!stats) { setCounters(t('testerextras.counters_no_answer', 'No answer to 0x1AA: the lifetime thermal counters need URTC firmware 0.3.3 or newer.')); return; }
    setHistory((before) => {
      const after = addSample(before, sampleOf(stats, Date.now()));
      saveHistory(typeof localStorage === 'undefined' ? undefined : localStorage, after);
      return after;
    });
    const last = stats.lastFault === 0
      ? t('testerextras.counters_none', 'none')
      : t(thermalFaultTextKey(stats), 'fault {{n}}', { n: stats.lastFault });
    const line = t('testerextras.counters_text', 'Thermal runaway faults ever: {{faults}} | Heater on: {{hours}} h | Last fault: {{last}}', { faults: stats.faultCount, hours: stats.heaterOnHours.toFixed(2), last });
    setCounters(stats.persisted ? line : `${line}\n${t('testerextras.counters_not_persisted', 'F-RAM not answering: the counters are RAM-only since the last boot.')}`);
  };

  // Read the counters again every so often while the board is connected, for the history; off until the person asks.
  const readCountersLatest = useRef(readCounters);
  readCountersLatest.current = readCounters;
  useEffect(() => {
    if (pollEvery === null || !ctx.isConnected) return;
    const timer = setInterval(() => { void readCountersLatest.current(); }, pollEvery * 1000);
    return () => clearInterval(timer);
  }, [pollEvery, ctx.isConnected]);
  const clearHistory = () => { setHistory([]); saveHistory(typeof localStorage === 'undefined' ? undefined : localStorage, []); };

  const read = async () => {
    if (!ctx.isConnected || busy) return;
    setBusy(true);
    setRecord(null);
    try {
      const chunks: Uint8Array[] = [];
      for (let i = 0; i < BLACK_BOX_CHUNK_COUNT; i++) {
        setMessage(t('testerextras.black_reading', 'Reading chunk {{n}} of {{total}}...', { n: i + 1, total: BLACK_BOX_CHUNK_COUNT }));
        const frames = await collectFrames(ctx, BLACK_BOX_QUERY_ID, chunkRequest(i), BLACK_BOX_CHUNK_ID, BLACK_BOX_FRAMES_PER_CHUNK, 600, 'Black box chunk');
        if (!frames) throw new Error(`chunk ${i} is missing or incomplete`);
        chunks.push(joinFrames(frames));
      }
      const raw = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
      let pos = 0;
      for (const c of chunks) { raw.set(c, pos); pos += c.length; }
      const parsed = parseBlackBox(raw);
      setRecord(parsed);
      const trigger = triggerIndex(parsed);
      setMessage(trigger === null
        ? t('testerextras.black_no_error', '{{count}} samples; no error flag in the record', { count: parsed.samples.length })
        : t('testerextras.black_summary', '{{count}} samples; the error flag is set at sample {{trigger}}', { count: parsed.samples.length, trigger }));
    } catch (e) {
      setMessage(t('testerextras.black_failed', 'The black box could not be read: {{reason}}', { reason: e instanceof Error ? e.message : String(e) }));
    } finally { setBusy(false); }
  };

  // Once for each rising edge of the error flag the board reports (0x111), when the option is on.
  useEffect(() => {
    if (systemError && !wasError.current && auto && ctx.isConnected) { void read(); }
    wasError.current = systemError;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [systemError]);

  const openSaved = async (file: File) => {
    try {
      if (file.size > 1024 * 1024) throw new Error(t('testerextras.black_open_big', 'the file is too big for a record'));
      const parsed = blackBoxFromText(await file.text());
      setRecord(parsed);
      setMessage(t('testerextras.black_open_ok', '{{name}}: {{count}} samples', { name: file.name, count: parsed.samples.length }));
    } catch (e) {
      setMessage(t('testerextras.black_open_failed', '{{name}} is not a record that can be read: {{reason}}', { name: file.name, reason: e instanceof Error ? e.message : String(e) }));
    }
  };

  const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
  return (
    <Section title={t('testerextras.black_title', 'Fault recorder (black box, 0x1A8/0x1A9)')} subtitle={t('testerextras.black_subtitle', 'Reads the last ten seconds the board recorded before an error and saves them as CSV or JSON.')}>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <button className={btnPrimaryCls} onClick={read} disabled={!ctx.isConnected || busy}>{t('testerextras.black_read', 'Read the black box')}</button>
        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="accent-purple-500" /> {t('testerextras.black_auto', 'Read it automatically when the board reports an error')}
        </label>
        <button className={btnCls} disabled={!record} onClick={() => record && downloadBlob(new Blob([blackBoxCsv(record)], { type: 'text/csv' }), `urtc_blackbox_${stamp()}.csv`)}>{t('testerextras.black_csv', 'Download CSV')}</button>
        <button className={btnCls} disabled={!record} onClick={() => record && downloadBlob(new Blob([blackBoxJson(record, new Date().toISOString())], { type: 'application/json' }), `urtc_blackbox_${stamp()}.json`)}>{t('testerextras.black_json', 'Download JSON')}</button>
      </div>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <label className={btnCls + ' cursor-pointer'}>
          {t('testerextras.black_open', 'Open a saved record (JSON or CSV)')}
          <input type="file" accept=".json,.csv,application/json,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void openSaved(f); e.target.value = ''; }} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <button className={btnCls} onClick={readCounters} disabled={!ctx.isConnected}>{t('testerextras.counters_read', 'Read the thermal counters')}</button>
        <label className="flex items-center gap-2 text-xs text-slate-300">
          {t('testerextras.counters_poll', 'Read them again every')}
          <select className={inputCls} data-testid="thermal-poll" value={pollEvery ?? ''} onChange={(e) => setPollEvery(e.target.value === '' ? null : Number(e.target.value))}>
            <option value="">{t('testerextras.counters_poll_off', 'never')}</option>
            {POLL_SECONDS.map((s) => <option key={s} value={s}>{t('testerextras.counters_poll_seconds', '{{n}} s', { n: s })}</option>)}
          </select>
        </label>
        <button className={btnCls} disabled={history.length === 0} onClick={() => downloadBlob(new Blob([thermalHistoryCsv(history)], { type: 'text/csv' }), `urtc_thermal_counters_${stamp()}.csv`)}>{t('testerextras.black_csv', 'Download CSV')}</button>
        <button className={btnCls} disabled={history.length === 0} onClick={clearHistory}>{t('testerextras.counters_clear', 'Clear the history')}</button>
      </div>
      {counters && <div className="text-xs text-slate-300 font-mono mb-3 whitespace-pre-line" data-testid="thermal-counters">{counters}</div>}
      {history.length >= 2
        ? <ThermalHistoryView history={history} />
        : history.length === 1 && <div className="text-xs text-slate-500 font-mono mb-3">{t('testerextras.counters_chart_need_two', 'The chart appears from the second reading.')}</div>}
      {message && <div className="text-xs text-slate-300 font-mono">{message}</div>}
      {record && <BlackBoxChartView record={record} />}
    </Section>
  );
};

// ---- Optional functions (0x1AE / 0x1AF) ----
const FeaturesPanelBody: React.FC<{ ctx: ToolCtx }> = ({ ctx }) => {
  const { t } = useTranslation();
  const confirm = useConfirmAction();
  const [mask, setMask] = useState(0);
  const [maskExt, setMaskExt] = useState(0);
  const [storedExt, setStoredExt] = useState(0);   // what the board keeps: a switch that is already on is not asked about again
  const [supportedExt, setSupportedExt] = useState(0);   // 0 until a head says it has a second byte: an older head is written with the five-byte form
  const [status, setStatus] = useState('');
  // What the board said it keeps, from the query of the board that is connected now; null until it has been read.
  const [read, setRead] = useState<{ stored: number; storedExt: number } | null>(null);
  useEffect(() => {
    if (ctx.isConnected) return;
    setRead(null); setMask(0); setMaskExt(0); setStoredExt(0); setSupportedExt(0); setStatus('');
  }, [ctx.isConnected]);
  const names = (m: number, ext = 0) => [
    ...FEATURE_BITS.filter(([bit]) => m & bit).map(([, key]) => t(`testerextras.${key}`)),
    ...FEATURE_EXT_BITS.filter(([bit]) => ext & bit).map(([, key]) => t(`testerextras.${key}`)),
  ].join(', ') || t('testerextras.features_none', 'none');

  const show = (data: number[] | undefined) => {
    const answer = parseFeaturesAnswer(data);
    if (!answer || !data) { setRead(null); setStatus(t('testerextras.features_no_answer', 'No answer (firmware without these functions)')); return; }
    setRead({ stored: answer.stored, storedExt: answer.storedExt });
    setMask(data[0] & 0xFF);
    setMaskExt(answer.storedExt);
    setStoredExt(answer.storedExt);
    setSupportedExt(answer.supportedExt);
    setStatus(t('testerextras.features_status', 'Stored: {{stored}} | In force: {{running}} | Supported: {{supported}}', {
      stored: names(answer.stored, answer.storedExt), running: names(answer.running, answer.runningExt), supported: names(answer.supported, answer.supportedExt),
    }));
  };
  const query = async () => { const r = await ctx.request(CAN_ID_FEATURES_RESP, FEATURES_QUERY_EXTENDED, CAN_ID_FEATURES_RESP, 1000, 'Query optional functions'); show(r?.data); };
  const write = async () => {
    if (!read) return;
    // asked again before writing: the write replaces the whole map, and another board or head may be there now
    const now = (await ctx.request(CAN_ID_FEATURES_RESP, FEATURES_QUERY_EXTENDED, CAN_ID_FEATURES_RESP, 1000, 'Query optional functions'))?.data;
    const current = parseFeaturesAnswer(now);
    if (!current || current.stored !== read.stored || current.storedExt !== read.storedExt) {
      show(now);
      setStatus(t('testerextras.features_changed', 'The board no longer reports what was read before (another board or head?). Nothing was written: check the boxes and write again.'));
      return;
    }
    const written = (mask & 32) !== 0 ? mask : mask & ~64;
    const off = names(read.stored & ~written, read.storedExt & ~maskExt);
    if (!(await confirm('program_config', { message: t('testerextras.features_write_confirm', 'The functions of the board are replaced by the ticked ones and stored in it. Switched off by this write: {{off}}.', { off }) }))) return;
    // the end of a slave update with a tool active is a safety relaxation: switching it ON gets a window of its own, and the decision is written to the frame log
    const relaxes = supportedExt !== 0 && (maskExt & supportedExt & FEATURE_EXT_ALLOW_UPDATE_ACTIVE_ACTUATOR) !== 0 && (storedExt & FEATURE_EXT_ALLOW_UPDATE_ACTIVE_ACTUATOR) === 0;
    if (relaxes && !(await confirm('update_active_actuator'))) return;
    // the release policy of the electromagnet belongs to the communication watchdog: without it the bit would do nothing
    const r = await ctx.request(CAN_ID_SET_FEATURES, featuresWriteFor(written, maskExt, supportedExt), CAN_ID_FEATURES_RESP, 1000,
      relaxes ? 'Write optional functions (CONFIRMED: the end of a slave update is accepted while a tool is active)' : 'Write optional functions');
    show(r?.data);
  };
  // The silence of the master of the emergency stop: read with the queries 3 and 4, written with the eight-byte form after the usual confirmation. Nothing is
  // written for a value outside the limits, while a firmware update is in progress or to a head that does not answer the query of its stored state.
  const [timeoutText, setTimeoutText] = useState('');
  const [timeoutStatus, setTimeoutStatus] = useState('');
  const readTimeout = async () => {
    const stored = parseEstopTimeoutAnswer((await ctx.request(CAN_ID_FEATURES_RESP, FEATURES_QUERY_ESTOP_STORED, CAN_ID_FEATURES_RESP, 1000, 'Query the silence of the master (stored)'))?.data);
    if (!stored) { setTimeoutStatus(t('testerextras.estop_timeout_unsupported')); return null; }
    const running = parseEstopTimeoutAnswer((await ctx.request(CAN_ID_FEATURES_RESP, FEATURES_QUERY_ESTOP_IN_FORCE, CAN_ID_FEATURES_RESP, 1000, 'Query the silence of the master (in force)'))?.data);
    setTimeoutStatus(t('testerextras.estop_timeout_result', { running: running ? running.timeoutMs : '?', stored: stored.timeoutMs }));
    return stored;
  };
  const writeTimeout = async () => {
    const ms = timeoutText.trim() === '' ? 0 : Number(timeoutText);
    if (!estopTimeoutValid(ms)) { setTimeoutStatus(t('testerextras.estop_timeout_invalid', { min: ESTOP_TIMEOUT_MIN_MS, max: ESTOP_TIMEOUT_MAX_MS })); return; }
    if (ctx.writesBlocked) return;
    if (!(await confirm('program_config'))) return;
    const before = parseEstopTimeoutAnswer((await ctx.request(CAN_ID_FEATURES_RESP, FEATURES_QUERY_ESTOP_STORED, CAN_ID_FEATURES_RESP, 1000, 'Query the silence of the master (stored)'))?.data);
    if (!before) { setTimeoutStatus(t('testerextras.estop_timeout_unsupported')); return; }
    const after = parseEstopTimeoutAnswer((await ctx.request(CAN_ID_SET_FEATURES, estopTimeoutWrite(before.stored, before.storedExt, ms), CAN_ID_FEATURES_RESP, 1000, 'Write the silence of the master'))?.data);
    if (!after) { setTimeoutStatus(t('testerextras.features_no_answer', 'No answer (firmware without these functions)')); return; }
    if (after.timeoutMs !== ms) { setTimeoutStatus(t('testerextras.estop_timeout_mismatch', { stored: after.timeoutMs })); return; }
    await readTimeout();
  };
  const [clearStatus, setClearStatus] = useState('');
  const clearError = async () => {
    if (clearErrorNeedsConfirmation() && !(await confirm('motion', { message: t('testerextras.clear_error_confirm', 'The board lifts its error. Make sure the cause is gone and that nothing near the tool can move, heat up or fire.') }))) return;
    const r = await ctx.request(CAN_ID_CLEAR_ERROR, clearErrorCommand(), CAN_ID_ACTIVE_TOOL_RESP, 1000, 'Clear error');
    const answer = r ? parseClearErrorAnswer(r.data) : null;
    if (!answer) { setClearStatus(t('testerextras.features_no_answer', 'No answer (firmware without these functions)')); return; }
    const outcomeKey = CLEAR_RESULT_KEYS[answer.clearResult];
    const outcome = outcomeKey ? t(`testerextras.${outcomeKey}`, { limit: CLEAR_ERROR_MAX_TEMP_C }) : `CODE_${answer.clearResult}`;
    const reasonKey = ERROR_REASON_KEYS[answer.errorReason];
    const lines = [t('testerextras.clear_error_result', 'Clear error: {{result}}', { result: outcome })];
    if (answer.systemError && reasonKey) lines.push(t('testerextras.error_reason_line', 'Error reason: {{reason}}', { reason: t(`testerextras.${reasonKey}`) }));
    setClearStatus(lines.join('\n'));
  };

  return (
    <Section title={t('testerextras.features_title', 'Optional functions (0x1AE/0x1AF)')} subtitle={t('testerextras.features_subtitle', 'All off by default. A change is stored in the board and acts after the next power-up.')}>
      <div className="flex flex-wrap gap-4 mb-3">
        {FEATURE_BITS.map(([bit, key]) => (
          <label key={bit} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input type="checkbox" checked={(mask & bit) !== 0} onChange={(e) => setMask(m => (e.target.checked ? m | bit : m & ~bit))} className="accent-purple-500" /> {t(`testerextras.${key}`)}
          </label>
        ))}
        {supportedExt !== 0 && FEATURE_EXT_BITS.filter(([bit]) => (supportedExt & bit) !== 0).map(([bit, key]) => (
          <label key={`ext${bit}`} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer" data-testid={`feature-ext-${bit}`}>
            <input type="checkbox" checked={(maskExt & bit) !== 0} onChange={(e) => setMaskExt(m => (e.target.checked ? m | bit : m & ~bit))} className="accent-purple-500" /> {t(`testerextras.${key}`)}
          </label>
        ))}
      </div>
      <div className="flex gap-3 mb-3">
        <button className={btnCls} onClick={query} disabled={!ctx.isConnected}>{t('testerextras.features_query', 'Query')}</button>
        <button className={btnPrimaryCls} onClick={write} disabled={!ctx.isConnected || !read} title={read ? undefined : t('testerextras.features_query_first', 'Write is available after Query has read this board.')} data-testid="features-write">{t('testerextras.features_write', 'Write')}</button>
        <button className={btnCls} onClick={clearError} disabled={!ctx.isConnected}>{t('testerextras.clear_error_button', 'Clear error')}</button>
      </div>
      {status && <div className="text-xs text-slate-300 font-mono">{status}</div>}
      <div className="flex flex-wrap items-center gap-3 my-3" data-testid="estop-timeout">
        <label className="text-xs text-slate-300">{t('testerextras.estop_timeout_label')}
          <input type="number" min={0} max={ESTOP_TIMEOUT_MAX_MS} step={1} value={timeoutText} placeholder="0" onChange={(e) => setTimeoutText(e.target.value)}
            className={`${inputCls} w-24 ml-2`} data-testid="estop-timeout-input" />
        </label>
        <button className={btnCls} onClick={readTimeout} disabled={!ctx.isConnected} data-testid="estop-timeout-read">{t('testerextras.estop_timeout_read')}</button>
        <button className={btnPrimaryCls} onClick={writeTimeout} disabled={!ctx.isConnected || ctx.writesBlocked === true} data-testid="estop-timeout-write">{t('testerextras.estop_timeout_write')}</button>
      </div>
      {timeoutStatus && <div className="text-xs text-slate-300 font-mono" data-testid="estop-timeout-status">{timeoutStatus}</div>}
      {clearStatus && <div className="text-xs text-slate-300 font-mono whitespace-pre-line" data-testid="clear-error-status">{clearStatus}</div>}
    </Section>
  );
};

// ---- Heater PID (0x1B9 / 0x1BA) ----
const PidPanelBody: React.FC<{ ctx: ToolCtx }> = ({ ctx }) => {
  const { t } = useTranslation();
  const confirm = useConfirmAction();
  const [kp, setKp] = useState('8');
  const [ki, setKi] = useState('0.2');
  const [kd, setKd] = useState('1.5');
  const [status, setStatus] = useState('');
  const unregisterAbort = useRef<(() => void) | null>(null);

  const show = (data: number[] | undefined) => {
    const state = data ? decodePidState(data) : null;
    if (!state) { setStatus(t('testerextras.pid_no_answer', 'No answer (firmware without the heater PID)')); return; }
    const key = PID_STATE_KEYS[state.state];
    setStatus(t('testerextras.pid_status', 'Kp {{kp}}  Ki {{ki}}  Kd {{kd}}  |  State: {{state}}  |  Heater output: {{duty}} %', {
      kp: state.kp, ki: state.ki, kd: state.kd, state: key ? t(`testerextras.${key}`) : `CODE_${state.state}`, duty: state.dutyPercent,
    }));
  };
  const send = async (action: number, description: string) => {
    const data = encodePidConfig(action, { kp, ki, kd });
    if (!data) { setStatus(t('testerextras.pid_bad_gains', 'The gains must be numbers from 0 to 600.')); return; }
    const r = await ctx.request(CAN_ID_PID_CONFIG, data, CAN_ID_PID_STATE_RESP, 1000, description);
    show(r?.data);
  };
  const store = async () => { if (await confirm('program_config')) await send(PID_ACTION_SET_GAINS, 'Store the PID gains'); };
  const autotune = async () => {
    if (await confirm('heater', { value: 1, message: t('testerextras.pid_autotune_confirm', 'The board will heat the tip around the current set-point of the soldering iron to find the gains, and store them. Set the set-point first (100 to 445 C) and stay beside the board.') })) {
      // STOP ALL aborts it: the autotune heats on its own until it ends.
      unregisterAbort.current ??= registerSafeOff(async () => {
        const data = encodePidConfig(PID_ACTION_AUTOTUNE_ABORT, { kp: '0', ki: '0', kd: '0' });
        if (!data) return false;
        await confirmedOff(() => ctx.sendFrame(CAN_ID_PID_CONFIG, data, 'Abort the PID autotune'));
        unregisterAbort.current?.();
        unregisterAbort.current = null;
        return true;
      });
      await send(PID_ACTION_AUTOTUNE_START, 'Start the PID autotune');
    }
  };

  return (
    <Section title={t('testerextras.pid_title', 'Heater PID (0x1B9/0x1BA)')} subtitle={t('testerextras.pid_subtitle', 'Needs the Heater PID function switched on above. The autotune heats the tip around the current set-point of the soldering iron and stores the gains it finds.')}>
      <div className="grid grid-cols-3 gap-3 mb-3 max-w-md">
        <Field label="Kp"><input type="text" inputMode="decimal" value={kp} onChange={(e) => setKp(e.target.value)} className={inputCls} /></Field>
        <Field label="Ki"><input type="text" inputMode="decimal" value={ki} onChange={(e) => setKi(e.target.value)} className={inputCls} /></Field>
        <Field label="Kd"><input type="text" inputMode="decimal" value={kd} onChange={(e) => setKd(e.target.value)} className={inputCls} /></Field>
      </div>
      <div className="flex flex-wrap gap-3 mb-3">
        <button className={btnCls} onClick={() => send(PID_ACTION_QUERY, 'Query the PID state')} disabled={!ctx.isConnected}>{t('testerextras.pid_query', 'Read the state')}</button>
        <button className={btnPrimaryCls} onClick={store} disabled={!ctx.isConnected}>{t('testerextras.pid_store', 'Store the gains')}</button>
        <button className={btnPrimaryCls} onClick={autotune} disabled={!ctx.isConnected}>{t('testerextras.pid_autotune', 'Start the autotune')}</button>
        <button className={btnCls} onClick={() => send(PID_ACTION_AUTOTUNE_ABORT, 'Abort the PID autotune')} disabled={!ctx.isConnected}>{t('testerextras.pid_abort', 'Abort the autotune')}</button>
      </div>
      {status && <div className="text-xs text-slate-300 font-mono">{status}</div>}
    </Section>
  );
};

// ---- Rack bench (simulated) ----
const RackBenchPanelBody: React.FC = () => {
  const { t } = useTranslation();
  const rackRef = useRef(new SimulatedRack());
  const clock = useRef({ now: 0, seq: 0 });
  const [slot, setSlot] = useState(0);
  const [tool, setTool] = useState(0);
  const [serial, setSerial] = useState(0);
  const [target, setTarget] = useState(200);
  const [advance, setAdvance] = useState(1000);
  const [minInterval, setMinInterval] = useState(rackRef.current.commandMinIntervalMs);
  const [headline, setHeadline] = useState('');
  const [, refresh] = useState(0);

  const act = (fn: () => string) => { try { setHeadline(fn()); } catch (e) { setHeadline(e instanceof Error ? e.message : String(e)); } refresh(n => n + 1); };
  const place = () => act(() => { rackRef.current.setSlot(slot, tool, serial); return `slot ${slot}: tool ${tool}${serial ? ` serial ${serial}` : ''}`; });
  const send = () => act(() => {
    clock.current.seq = (clock.current.seq + 1) & 0xFF;
    rackRef.current.commandMinIntervalMs = minInterval;
    const reply = rackRef.current.receive(encodeSetPreheat(clock.current.seq, tool, target), clock.current.now);
    if (reply.detail === 'throttled') return t('testerextras.rack_throttled', 'command held back: the minimum interval has not passed');
    // the reason is read back from the reply frame, as a program that listens to the rack would read it
    const parsed = parseRackReply(reply.frame);
    const words: Record<string, string> = {
      applied: t('testerextras.rack_reply_applied', 'applied'), repeat: t('testerextras.rack_reply_repeat', 'already applied (repeat)'),
      wrong_length: t('testerextras.rack_reply_wrong_length', 'refused: wrong data length'), tool_absent: t('testerextras.rack_reply_tool_absent', 'refused: the slot holds no tool'),
      temp_out_of_range: t('testerextras.rack_reply_temp_out_of_range', 'refused: temperature above the limit'), tool_invalid: t('testerextras.rack_reply_tool_invalid', 'refused: not a valid tool number'),
      not_heatable: t('testerextras.rack_reply_not_heatable', 'refused: this tool has no heater'), held_rate: t('testerextras.rack_reply_held_rate', 'held: too soon after the previous command, send it again later'),
      unknown_command: t('testerextras.rack_reply_unknown_command', 'refused: the rack does not know this command'),
      preheat_limit: t('testerextras.rack_reply_preheat_limit', 'refused: the pre-heat limit of this slot was reached, send 0 or swap the tool'),
    };
    const said = parsed ? ` - ${words[parsed.reason]}` : '';
    return `${reply.kind.toUpperCase()}${reply.action !== 'none' ? ` ${reply.action}` : ''}${reply.detail ? ` (${reply.detail})` : ''}${said}`;
  });
  const wait = () => act(() => {
    clock.current.now += Math.max(0, advance);
    const cut = rackRef.current.tick(clock.current.now);
    return `time ${clock.current.now} ms${cut ? `; ${cut} slot(s) sent to the safe state` : ''}`;
  });
  const exportStatus = () => {
    const rack = rackRef.current;
    const slots = rack.slots.map((s, i) => ({ slot: i, occupied: s.occupied, tool_id: s.occupied ? s.toolId : null, serial: s.serial || null, unit: unitKey(s), target_c: s.targetC, expired: rack.expired.has(i) }));
    const doc = { schema: 1, name: 'URTC rack bench', source: 'simulation', occupied: slots.filter(s => s.occupied).length, slot_count: slots.length, slots };
    downloadBlob(new Blob([JSON.stringify(doc, null, 2) + '\n'], { type: 'application/json' }), 'rack_status.json');
  };

  return (
    <Section title={t('testerextras.rack_title', 'Rack bench (simulated, no board)')} subtitle={t('testerextras.rack_subtitle', 'The serial protocol and the behaviour of the tool rack, simulated here. The identity of a head is its type plus its serial number.')}>
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 mb-3">
        <Field label={t('testerextras.rack_slot', 'Slot')}><input type="number" min={0} max={7} value={slot} onChange={(e) => setSlot(safeInt(e.target.value, 0, 0, 7))} className={inputCls} /></Field>
        <Field label={t('testerextras.rack_tool', 'Tool')}><input type="number" min={0} max={24} value={tool} onChange={(e) => setTool(safeInt(e.target.value, 0, 0, 24))} className={inputCls} /></Field>
        <Field label={t('testerextras.rack_serial', 'Serial')}><input type="number" min={0} max={255} value={serial} onChange={(e) => setSerial(safeInt(e.target.value, 0, 0, 255))} className={inputCls} /></Field>
        <Field label={t('testerextras.rack_target', 'Target C')}><input type="number" min={0} max={400} value={target} onChange={(e) => setTarget(safeInt(e.target.value, 0, 0, 400))} className={inputCls} /></Field>
        <Field label={t('testerextras.rack_advance', 'Advance time (ms)')}><input type="number" min={0} value={advance} onChange={(e) => setAdvance(safeInt(e.target.value, 1000, 0, 3_600_000))} className={inputCls} /></Field>
        <Field label={t('testerextras.rack_min_interval', 'Minimum interval between commands (ms, 0 = off)')}><input type="number" min={0} max={60000} value={minInterval} onChange={(e) => setMinInterval(safeInt(e.target.value, RACK_COMMAND_MIN_INTERVAL_MS, 0, 60_000))} className={inputCls} /></Field>
      </div>
      <div className="flex flex-wrap gap-3 mb-3">
        <button className={btnCls} onClick={place}>{t('testerextras.rack_place', 'Rack the head')}</button>
        <button className={btnPrimaryCls} onClick={send}>{t('testerextras.rack_send', 'Send pre-heat')}</button>
        <button className={btnCls} onClick={wait}>{t('testerextras.rack_advance', 'Advance time (ms)')}</button>
        <button className={btnCls} onClick={exportStatus}>{t('testerextras.rack_export', 'Download the status page')}</button>
      </div>
      {headline && <div className="text-xs text-slate-300 font-mono mb-2">{headline}</div>}
      <pre className="text-[11px] text-slate-400 font-mono">{rackRef.current.slots.map((s, i) => s.occupied
        ? `slot ${i}: tool ${s.toolId} (${unitKey(s) ?? t('testerextras.rack_no_serial', 'no serial')}) -> ${s.targetC} C${rackRef.current.expired.has(i) ? ` ${t('testerextras.rack_limit', 'limit reached')}` : ''}`
        : `slot ${i}: ${t('testerextras.rack_empty', 'empty')}`).join('\n')}</pre>
    </Section>
  );
};

// ---- Thermal view (tool 22, 0x250 to 0x255) ----
const MLX90641_VARIANT = MLX_SENSOR_VARIANTS.findIndex((name) => name.startsWith('MLX90641'));
const ThermalViewPanelBody: React.FC<{ ctx: ToolCtx }> = ({ ctx }) => {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState<ThermalFrame | null>(null);
  const [simulated, setSimulated] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !frame) return;
    const height = frame.length, width = frame[0].length;
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return;
    const image = context.createImageData(width, height);
    const rgb = thermalRgb(frame);
    for (let i = 0; i < width * height; i++) { image.data[i * 4] = rgb[i * 3]; image.data[i * 4 + 1] = rgb[i * 3 + 1]; image.data[i * 4 + 2] = rgb[i * 3 + 2]; image.data[i * 4 + 3] = 255; }
    context.putImageData(image, 0, 0);
  }, [frame]);

  const stats = frame ? thermalRegionStats(frame, 0, 0, frame[0].length, frame.length) : null;

  const readBoard = async () => {
    if (!ctx.isConnected) return;
    try {
      // the sensor the head carries: the 16x12 one has 12 chunks, the others 48; a firmware that does not answer has the 32x24 one
      const code = (await ctx.request(CAN_ID_MLX_VARIANT_RESP, [], CAN_ID_MLX_VARIANT_RESP, 500, 'Query MLX sensor variant'))?.data[0];
      const variant = code === MLX90641_VARIANT ? '90641' : '90640';
      await ctx.sendFrame(THERMAL_TRIGGER_ID, [], 'Thermal trigger');
      await waitThermalReady(async () => (await ctx.request(THERMAL_STATUS_ID, [], THERMAL_STATUS_ID, 200, 'Thermal status'))?.data ?? null);
      const chunks = new Map<number, number[]>();
      for (let i = 0; i < thermalChunkCount(variant); i++) {
        const frames = await retryUntil(3, () => collectFrames(ctx, THERMAL_CALIBRATED_REQUEST_ID, [i], THERMAL_CALIBRATED_CHUNK_ID, THERMAL_FRAMES_PER_CHUNK, 500, 'Thermal chunk'));
        if (!frames) throw new Error(`chunk ${i} was not answered with four frames after three requests`);
        chunks.set(i, frames.flat());
      }
      setFrame(assembleThermal(chunks, variant)); setSimulated(false); setMessage('');
    } catch (e) {
      setMessage(t('testerextras.thermal_failed', 'The thermal image could not be read: {{reason}}', { reason: e instanceof ThermalStatusError ? (e.reason === 'capture_error' ? t('testerextras.thermal_head_error', 'the head reports a capture error') : t('testerextras.thermal_head_not_ready', 'the head did not become ready')) : e instanceof Error ? e.message : String(e) }));
    }
  };

  return (
    <Section title={t('testerextras.thermal_title', 'Thermal view (tool 22, 0x250 to 0x255)')} subtitle={t('testerextras.thermal_subtitle', 'The thermal image in false colour, from the board or simulated.')}>
      <div className="flex gap-3 mb-3">
        <button className={btnCls} onClick={() => { setFrame(syntheticThermalFrame()); setSimulated(true); setMessage(''); }}>{t('testerextras.thermal_simulated', 'Show a simulated image')}</button>
        <button className={btnPrimaryCls} onClick={readBoard} disabled={!ctx.isConnected}>{t('testerextras.thermal_read', 'Read from the board')}</button>
      </div>
      {frame && <canvas ref={canvasRef} style={{ imageRendering: 'pixelated', width: 384, maxWidth: '100%' }} className="border border-slate-700 rounded" />}
      {simulated && <div className="text-xs text-amber-300 mt-2">{t('testerextras.thermal_banner_sim', 'SIMULATED image: no board was read')}</div>}
      {stats && <div className="text-xs text-slate-300 font-mono mt-2">{t('testerextras.thermal_stats', 'min {{min}} C, max {{max}} C, mean {{mean}} C', { min: stats.minimum.toFixed(1), max: stats.maximum.toFixed(1), mean: stats.mean.toFixed(1) })}</div>}
      {message && <div className="text-xs text-red-300 mt-2">{message}</div>}
    </Section>
  );
};


// ---- History of the evidence (the records the flasher, the tester and the updater write) ----
const EVIDENCE_FILE_LIMIT = 500;
const EVIDENCE_SIZE_LIMIT = 8_000_000;

const EvidenceHistoryPanelBody: React.FC = () => {
  const { t } = useTranslation();
  const [entries, setEntries] = useState<EvidenceEntry[]>([]);
  const [kind, setKind] = useState('');
  const [outcome, setOutcome] = useState('');
  const [text, setText] = useState('');
  const [onlyInvalid, setOnlyInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trustText, setTrustText] = useState(() => loadTrustText());
  const [trustKept, setTrustKept] = useState(true);
  const trust = useMemo(() => parseTrustStore(trustText), [trustText]);
  // only what reads as alias=public key is kept in this browser: a line that is anything else is never written
  const onTrustChange = (value: string) => {
    setTrustText(value);
    setTrustKept(saveTrustText(formatTrustStore(parseTrustStore(value).store)));
  };

  const [trustNote, setTrustNote] = useState('');
  // a file of trusted keys is taken whole or not at all (see importTrustFile); what it holds is added to the list
  const importTrust = async (file: File | undefined) => {
    if (!file) return;
    const result = file.size > TRUST_FILE_MAX_BYTES ? { ok: false as const, reason: 'too_big' as const, detail: 0 } : importTrustFile(await file.text());
    if (!result.ok) { setTrustNote(t(`testerextras.evidence_trust_refused_${result.reason}`, result.reason, { count: result.detail })); return; }
    const text = formatTrustStore(mergeTrustStore(trust.store, result.store));
    setTrustText(text);
    setTrustKept(saveTrustText(text));
    setTrustNote(t('testerextras.evidence_trust_imported', '{{count}} key(s) added from the file', { count: Object.keys(result.store).length }));
  };

  const load = async (files: FileList | null) => {
    if (!files) return;
    setBusy(true);
    const all: EvidenceEntry[] = [];
    for (const file of Array.from(files).slice(0, EVIDENCE_FILE_LIMIT)) {
      if (file.size > EVIDENCE_SIZE_LIMIT) { all.push({ file: file.name, line: 0, record: {}, problems: [`the file is bigger than ${EVIDENCE_SIZE_LIMIT} bytes and was not read`], valid: false, time: '', signature: 'unsigned' }); continue; }
      all.push(...await parseEvidenceFile(file.name, await file.text()));
    }
    setEntries(all);
    setBusy(false);
  };

  const shown = selectEvidence(entries, { kind: kind || undefined, outcome: outcome || undefined, text: text || undefined, onlyInvalid });
  const summary = summarizeEvidence(entries);
  const stamp = () => new Date().toISOString().replace(/[-:]/g, '').slice(0, 15);

  return (
    <Section title={t('testerextras.evidence_title', 'History of the evidence')} subtitle={t('testerextras.evidence_subtitle', 'The records (urtc-evidence/1) that the flasher, the tester and the updater write: each one is checked and the list shows the newest first. Nothing is uploaded: the files are read in this page.')}>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
        <Field label={t('testerextras.evidence_choose', 'Choose the evidence files (.json, .jsonl)')}><input type="file" multiple accept=".json,.jsonl,application/json" disabled={busy} onChange={(e) => { void load(e.target.files); }} className={inputCls} /></Field>
        <Field label={t('testerextras.evidence_kind', 'Kind')}>
          <select value={kind} onChange={(e) => setKind(e.target.value)} className={inputCls}>
            <option value="">{t('testerextras.evidence_all', 'all')}</option>
            {EVIDENCE_KINDS.map(k => <option key={k} value={k}>{k}</option>)}
          </select>
        </Field>
        <Field label={t('testerextras.evidence_outcome', 'Outcome')}>
          <select value={outcome} onChange={(e) => setOutcome(e.target.value)} className={inputCls}>
            <option value="">{t('testerextras.evidence_all', 'all')}</option>
            {EVIDENCE_OUTCOMES.map(o => <option key={o} value={o}>{o}</option>)}
          </select>
        </Field>
        <Field label={t('testerextras.evidence_search', 'Search')}><input type="text" value={text} onChange={(e) => setText(e.target.value)} className={inputCls} /></Field>
      </div>
      <details className="mb-3 text-xs" data-testid="evidence-trust">
        <summary className="cursor-pointer text-slate-400">{t('testerextras.evidence_trust_label', 'Trusted keys (one per line: alias=public key in hexadecimal)')}</summary>
        <textarea
          value={trustText}
          onChange={(e) => onTrustChange(e.target.value)}
          rows={4}
          spellCheck={false}
          aria-label={t('testerextras.evidence_trust_label', 'Trusted keys (one per line: alias=public key in hexadecimal)')}
          className={`${inputCls} font-mono mt-2`}
          placeholder="Ana=d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a"
        />
        <p className="text-[11px] text-slate-500 mt-1">{t('testerextras.evidence_trust_hint', 'Public keys only, never a private key.')}</p>
        <div className="flex flex-wrap items-center gap-3 mt-2">
          <button className={btnCls} disabled={Object.keys(trust.store).length === 0} onClick={() => downloadBlob(new Blob([exportTrustFile(trust.store)], { type: 'application/json' }), 'urtc_trusted_keys.json')}>{t('testerextras.evidence_trust_export', 'Save the list (JSON file)')}</button>
          <label className="text-[11px] text-slate-400">
            {t('testerextras.evidence_trust_import', 'Add keys from a file (JSON)')}
            <input type="file" accept=".json,application/json" data-testid="trust-import" className={`${inputCls} mt-1`} onChange={(e) => { void importTrust(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </div>
        {trustNote && <p className="text-[11px] text-amber-300 mt-1" role="status">{trustNote}</p>}
        {trust.problems > 0 && <p className="text-[11px] text-amber-300 mt-1" role="alert">{t('testerextras.evidence_trust_problems', '{{count}} line(s) were not read as alias=public key and were left out', { count: trust.problems })}</p>}
        {!trustKept && <p className="text-[11px] text-amber-300 mt-1" role="alert">{t('testerextras.evidence_trust_not_saved', 'This browser would not keep the list')}</p>}
      </details>
      <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer mb-3">
        <input type="checkbox" checked={onlyInvalid} onChange={(e) => setOnlyInvalid(e.target.checked)} className="accent-purple-500" /> {t('testerextras.evidence_only_invalid', 'Only the records that are not valid')}
      </label>
      <div className="text-xs text-slate-300 font-mono mb-2">{t('testerextras.evidence_summary', '{{records}} records, {{valid}} valid, {{invalid}} not valid', { records: summary.records, valid: summary.valid, invalid: summary.invalid })}</div>
      <div className="flex gap-3 mb-3">
        <button className={btnCls} disabled={shown.length === 0} onClick={() => downloadBlob(new Blob([evidenceCsv(shown)], { type: 'text/csv' }), `urtc_evidence_history_${stamp()}.csv`)}>{t('testerextras.evidence_csv', 'Download the list (CSV)')}</button>
      </div>
      {shown.length === 0
        ? <div className="text-xs text-slate-500">{t('testerextras.evidence_empty', 'No records')}</div>
        : (
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] font-mono text-slate-300">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="pr-3">{t('testerextras.evidence_col_time', 'Time (UTC)')}</th><th className="pr-3">{t('testerextras.evidence_kind', 'Kind')}</th><th className="pr-3">{t('testerextras.evidence_outcome', 'Outcome')}</th>
                  <th className="pr-3">{t('testerextras.evidence_col_tool', 'Tool')}</th><th className="pr-3">{t('testerextras.evidence_col_subject', 'Board')}</th><th className="pr-3">{t('testerextras.evidence_col_versions', 'Versions')}</th>
                  <th>{t('testerextras.evidence_col_file', 'File')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((entry, index) => {
                  const row = evidenceRow(entry);
                  return (
                    <React.Fragment key={`${entry.file}:${entry.line}:${index}`}>
                      <tr className={entry.valid ? '' : 'text-red-400'}>
                        <td className="pr-3">{row.time || '-'}</td><td className="pr-3">{row.kind || '-'}</td><td className="pr-3">{row.outcome || '-'}</td><td className="pr-3">{row.tool || '-'}</td>
                        <td className="pr-3">{row.subject}</td><td className="pr-3">{row.versionAfter ? `${row.versionBefore || '?'} -> ${row.versionAfter}` : row.versionBefore}</td>
                        <td>{row.file}{entry.valid ? '' : ` [${t('testerextras.evidence_not_valid', 'NOT VALID')}]`}{(() => { const view = signatureView(entry, trust.store); return view.state === 'unsigned' ? '' : ` [${t(`testerextras.evidence_sig_${view.state}`, view.state, { alias: view.alias })}]`; })()}</td>
                      </tr>
                      {entry.problems.map(problem => <tr key={problem} className="text-red-400"><td colSpan={7} className="pl-4">{problem}</td></tr>)}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
    </Section>
  );
};

// These two panels take no props: memoized, they are drawn again only when their own state changes, never because a frame reached the screen above them.
export const RackBenchPanel = React.memo(RackBenchPanelBody);
export const EvidenceHistoryPanel = React.memo(EvidenceHistoryPanelBody);

// Memoized: the page draws again on every frame that reaches it, and the context it hands down is one stable object, so a panel is drawn again only when its own state or props change.
export const BlackBoxPanel = React.memo(BlackBoxPanelBody);
export const FeaturesPanel = React.memo(FeaturesPanelBody);
export const PidPanel = React.memo(PidPanelBody);
export const ThermalViewPanel = React.memo(ThermalViewPanelBody);
