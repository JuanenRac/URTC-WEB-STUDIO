// GENERATED from spec/tools.json by tools/generate_tools.py - do not edit by hand.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// GPL-3.0-or-later - see LICENSE

export type UrtcToolKind = 'motion' | 'telemetry' | 'external' | 'actuator';
export type UrtcExpansionNeed = 'none' | 'recommended' | 'required';

/** A text of a panel: an existing translated text (key and its English default), or a plain one that is not translated. */
export type UrtcPanelText = { key: string; default: string; param?: string } | { text: string };

export type UrtcPanelControl =
  | { id: string; type: 'range' | 'number'; label: UrtcPanelText; min: number; max: number; default: number }
  | { id: string; type: 'select'; label: UrtcPanelText; default: string | number; options: { value: string | number; label: UrtcPanelText }[] }
  | { id: string; type: 'checkbox'; label: UrtcPanelText; default: boolean }
  | { id: string; type: 'hex'; label: UrtcPanelText; default: string };

export interface UrtcPanelReading {
  id: string; label: UrtcPanelText; message: string; canId: number; offset: number; width: 1 | 2;
  format?: 'yes_no' | 'count' | 'last_seen'; match?: number; unit?: string; graph_max?: number;
}

/** What a query shows: the number at `offset` (big-endian, `width` bytes), or the text of the state it stands for. */
export interface UrtcPanelResult {
  label?: UrtcPanelText; offset: number; width: 1 | 2 | 4; signed?: boolean; states?: { value: number; label: UrtcPanelText }[];
}

export interface UrtcPanelAction {
  type: 'keepalive' | 'send' | 'stop' | 'latched' | 'query' | 'image';
  message: string; canId: number; encoder?: string; args?: (string | number)[]; description?: string;
  label?: UrtcPanelText; confirm?: string; confirm_value?: string;
  off_encoder?: string; off_description?: string; watchdog_ms?: number; reset?: string[];
  description_on?: string; description_off?: string;
  /** keepalive: the pause between two repeats when it is not the usual one; send: the first argument goes as 0 unless the repeated command of the section is on. */
  interval_ms?: number; gate_first?: boolean;
  /** query and image: the message that answers (the one asked when absent), how long to wait, a query shows `result` and `auto` asks when the adapter connects. */
  response?: string; respCanId?: number; timeout_ms?: number; result?: UrtcPanelResult; auto?: boolean;
  /** image: `chunks` requests of `frames_per_chunk` frames, signed 16-bit pixels divided by `scale`, `columns` per row, colour scale from 0 to `max_value`. */
  chunks?: number; frames_per_chunk?: number; columns?: number; scale?: number; max_value?: number; progress?: UrtcPanelText; error?: UrtcPanelText;
}

export interface UrtcPanelSection {
  title: UrtcPanelText; subtitle?: UrtcPanelText; notice?: UrtcPanelText;
  controls?: UrtcPanelControl[]; telemetry?: UrtcPanelReading[]; actions?: UrtcPanelAction[];
}

export interface UrtcToolPanel { sections: UrtcPanelSection[] }

export interface UrtcToolProfile {
  id: number;
  name: string;
  category: 'Shipped (v0.0)' | 'Expansion (v0.1)';
  description: string;
  heroMetricLabel: string;
  heroMetricUnit: string;
  defaultSetpoint: number;
  minVal: number;
  maxVal: number;
  watchdogMs?: number;
  pinsUsed: string[];
  features: string[];
  iconFrames: string[];
  kind: UrtcToolKind;
  shortName: string;
  expansionBoard: UrtcExpansionNeed;
  panel?: UrtcToolPanel;
}

export const URTC_TOOL_PROFILES: UrtcToolProfile[] = [
  {
    "id": 0,
    "name": "T12 Soldering Station",
    "category": "Shipped (v0.0)",
    "description": "PID temperature control with direct ADC feedback for standard T12 soldering tips. Safety timeout watchdog protects tip from oxidation.",
    "heroMetricLabel": "TIP TEMP",
    "heroMetricUnit": "°C",
    "defaultSetpoint": 320,
    "minVal": 150,
    "maxVal": 445,
    "watchdogMs": 250,
    "pinsUsed": [
      "PA0 (T12 thermocouple ADC)",
      "PA1 (heater MOSFET)",
      "PB3 (STEP) - wire feeder",
      "PB5 (DIR) - wire feeder",
      "PB6 (driver enable) - wire feeder"
    ],
    "features": [
      "Thermal PID Control",
      "ADC Thermocouple Reader",
      "Solder Wire Feeder",
      "Watchdog Safety Cutoff"
    ],
    "iconFrames": [
      "IRON_1",
      "IRON_2",
      "IRON_3",
      "IRON_4"
    ],
    "kind": "motion",
    "shortName": "Soldering Iron",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "key": "testertool.soldering_heater_title",
            "default": "Heater (0x130 / telemetry 0x135)"
          },
          "controls": [
            {
              "id": "temp",
              "type": "number",
              "label": {
                "key": "testertool.setpoint_0_445",
                "default": "Setpoint (0-445 C)"
              },
              "min": 0,
              "max": 445,
              "default": 220
            }
          ],
          "actions": [
            {
              "type": "keepalive",
              "message": "SOLDER_SETPOINT",
              "canId": 304,
              "encoder": "solderSetpoint",
              "args": [
                "temp"
              ],
              "off_encoder": "solderOff",
              "description": "Soldering iron setpoint",
              "off_description": "Soldering iron off",
              "confirm": "heater",
              "confirm_value": "temp",
              "watchdog_ms": 250
            }
          ],
          "telemetry": [
            {
              "id": "live",
              "label": {
                "key": "testertool.live_label",
                "default": "Live:"
              },
              "message": "SOLDER_TELEMETRY",
              "canId": 309,
              "offset": 0,
              "width": 2,
              "unit": "C",
              "graph_max": 450
            }
          ]
        },
        {
          "title": {
            "key": "testertool.wire_feeder_title",
            "default": "Wire Feeder (0x120 motion, 0x131/0x132 position)"
          },
          "controls": [
            {
              "id": "dir",
              "type": "select",
              "label": {
                "key": "testertool.direction_label",
                "default": "Direction"
              },
              "default": "fwd",
              "options": [
                {
                  "value": "fwd",
                  "label": {
                    "key": "testertool.forward",
                    "default": "Forward"
                  }
                },
                {
                  "value": "rev",
                  "label": {
                    "key": "testertool.reverse",
                    "default": "Reverse"
                  }
                }
              ]
            },
            {
              "id": "steps",
              "type": "number",
              "label": {
                "key": "testertool.steps_label",
                "default": "Steps"
              },
              "min": 1,
              "max": 4294967295,
              "default": 200
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.move",
                "default": "Move"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionMove",
              "args": [
                "dir",
                "steps"
              ],
              "description": "Move feeder",
              "confirm": "motion"
            },
            {
              "type": "query",
              "label": {
                "key": "testertool.query",
                "default": "Query"
              },
              "message": "SOLDER_FEEDER_POS",
              "canId": 306,
              "timeout_ms": 1500,
              "description": "Query feeder position",
              "auto": true,
              "result": {
                "label": {
                  "key": "testertool.position_label",
                  "default": "Position:"
                },
                "offset": 0,
                "width": 4,
                "signed": true
              }
            },
            {
              "type": "send",
              "label": {
                "key": "testertool.reset",
                "default": "Reset"
              },
              "message": "SOLDER_FEEDER_RESET",
              "canId": 305,
              "encoder": "feederReset",
              "description": "Reset feeder position",
              "confirm": "feeder_reset"
            }
          ]
        }
      ]
    }
  },
  {
    "id": 1,
    "name": "SMT Solder Paste Dispenser",
    "category": "Shipped (v0.0)",
    "description": "Millimetric syringe feed control with a stepper driver for solder paste deposition on PCBs.",
    "heroMetricLabel": "DISPENSE RATE",
    "heroMetricUnit": "mm/s",
    "defaultSetpoint": 1.5,
    "minVal": 0.1,
    "maxVal": 10,
    "pinsUsed": [
      "PB3 (STEP)",
      "PB5 (DIR)",
      "PB6 (driver enable)"
    ],
    "features": [
      "Stepper Feed Control",
      "Direction Reversal"
    ],
    "iconFrames": [
      "PASTE_1",
      "PASTE_2",
      "PASTE_3",
      "PASTE_4"
    ],
    "kind": "motion",
    "shortName": "Paste Dispenser",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "text": "{tool} (0x120)"
          },
          "subtitle": {
            "key": "testertool.motion_subtitle",
            "default": "One-shot move, no telemetry, no comms watchdog."
          },
          "controls": [
            {
              "id": "dir",
              "type": "select",
              "label": {
                "key": "testertool.direction_label",
                "default": "Direction"
              },
              "default": "fwd",
              "options": [
                {
                  "value": "fwd",
                  "label": {
                    "key": "testertool.forward",
                    "default": "Forward"
                  }
                },
                {
                  "value": "rev",
                  "label": {
                    "key": "testertool.reverse",
                    "default": "Reverse"
                  }
                }
              ]
            },
            {
              "id": "steps",
              "type": "number",
              "label": {
                "key": "testertool.steps_label",
                "default": "Steps"
              },
              "min": 1,
              "max": 4294967295,
              "default": 200
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.move",
                "default": "Move"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionMove",
              "args": [
                "dir",
                "steps"
              ],
              "description": "Move",
              "confirm": "motion"
            },
            {
              "type": "stop",
              "label": {
                "key": "testertool.stop",
                "default": "Stop"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionStop",
              "args": [
                "dir"
              ],
              "description": "Stop"
            }
          ]
        }
      ]
    }
  },
  {
    "id": 2,
    "name": "Thermal Paste / Liquid Dispenser",
    "category": "Shipped (v0.0)",
    "description": "Stepper-driven dispenser for high-viscosity thermal pastes, conformal gels and UV adhesives.",
    "heroMetricLabel": "FLOW RATE",
    "heroMetricUnit": "µL/s",
    "defaultSetpoint": 5,
    "minVal": 0.5,
    "maxVal": 50,
    "pinsUsed": [
      "PB3 (STEP)",
      "PB5 (DIR)",
      "PB6 (driver enable)"
    ],
    "features": [
      "Stepper Feed Control",
      "Direction Reversal"
    ],
    "iconFrames": [
      "LIQUID_1",
      "LIQUID_2",
      "LIQUID_3",
      "LIQUID_4"
    ],
    "kind": "motion",
    "shortName": "Liquid Dispenser",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "text": "{tool} (0x120)"
          },
          "subtitle": {
            "key": "testertool.motion_subtitle",
            "default": "One-shot move, no telemetry, no comms watchdog."
          },
          "controls": [
            {
              "id": "dir",
              "type": "select",
              "label": {
                "key": "testertool.direction_label",
                "default": "Direction"
              },
              "default": "fwd",
              "options": [
                {
                  "value": "fwd",
                  "label": {
                    "key": "testertool.forward",
                    "default": "Forward"
                  }
                },
                {
                  "value": "rev",
                  "label": {
                    "key": "testertool.reverse",
                    "default": "Reverse"
                  }
                }
              ]
            },
            {
              "id": "steps",
              "type": "number",
              "label": {
                "key": "testertool.steps_label",
                "default": "Steps"
              },
              "min": 1,
              "max": 4294967295,
              "default": 200
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.move",
                "default": "Move"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionMove",
              "args": [
                "dir",
                "steps"
              ],
              "description": "Move",
              "confirm": "motion"
            },
            {
              "type": "stop",
              "label": {
                "key": "testertool.stop",
                "default": "Stop"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionStop",
              "args": [
                "dir"
              ],
              "description": "Stop"
            }
          ]
        }
      ]
    }
  },
  {
    "id": 3,
    "name": "Smart Electric Screwdriver",
    "category": "Shipped (v0.0)",
    "description": "Screwdriver rotation through the stepper interface for electronics assembly. Torque limiting is planned: there is no torque sensing yet.",
    "heroMetricLabel": "TORQUE LIMIT",
    "heroMetricUnit": "N·cm",
    "defaultSetpoint": 12,
    "minVal": 1,
    "maxVal": 35,
    "pinsUsed": [
      "PB3 (STEP)",
      "PB5 (DIR)",
      "PB6 (driver enable)"
    ],
    "features": [
      "Reversible Drive",
      "Stepper Rotation"
    ],
    "iconFrames": [
      "SCREW_1",
      "SCREW_2",
      "SCREW_3",
      "SCREW_4"
    ],
    "kind": "motion",
    "shortName": "Screwdriver",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "text": "{tool} (0x120)"
          },
          "subtitle": {
            "key": "testertool.motion_subtitle",
            "default": "One-shot move, no telemetry, no comms watchdog."
          },
          "controls": [
            {
              "id": "dir",
              "type": "select",
              "label": {
                "key": "testertool.direction_label",
                "default": "Direction"
              },
              "default": "fwd",
              "options": [
                {
                  "value": "fwd",
                  "label": {
                    "key": "testertool.forward",
                    "default": "Forward"
                  }
                },
                {
                  "value": "rev",
                  "label": {
                    "key": "testertool.reverse",
                    "default": "Reverse"
                  }
                }
              ]
            },
            {
              "id": "steps",
              "type": "number",
              "label": {
                "key": "testertool.steps_label",
                "default": "Steps"
              },
              "min": 1,
              "max": 4294967295,
              "default": 200
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.move",
                "default": "Move"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionMove",
              "args": [
                "dir",
                "steps"
              ],
              "description": "Move",
              "confirm": "motion"
            },
            {
              "type": "stop",
              "label": {
                "key": "testertool.stop",
                "default": "Stop"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionStop",
              "args": [
                "dir"
              ],
              "description": "Stop"
            }
          ]
        }
      ]
    }
  },
  {
    "id": 4,
    "name": "Vacuum / Pneumatic Gripper",
    "category": "Shipped (v0.0)",
    "description": "Vacuum pick-and-place head with pressure and part-detect readings for IC and passive component handling.",
    "heroMetricLabel": "VACUUM LEVEL",
    "heroMetricUnit": "kPa",
    "defaultSetpoint": -65,
    "minVal": -90,
    "maxVal": 0,
    "pinsUsed": [
      "PB0 (pressure sensor ADC)",
      "PB3 (digital part sensor)"
    ],
    "features": [
      "Part Detect Feedback",
      "Pressure Reading (ADC)"
    ],
    "iconFrames": [
      "VACUUM_1",
      "VACUUM_2",
      "VACUUM_3",
      "VACUUM_4"
    ],
    "kind": "telemetry",
    "shortName": "Vacuum Pickup",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "key": "testertool.vacuum_title",
            "default": "Vacuum Pickup (0x145, telemetry only)"
          },
          "subtitle": {
            "key": "testertool.vacuum_subtitle",
            "default": "Passively pushed by the firmware - no command to send."
          },
          "telemetry": [
            {
              "id": "adc",
              "label": {
                "key": "testertool.adc_label",
                "default": "ADC:"
              },
              "message": "VACUUM_TELEMETRY",
              "canId": 325,
              "offset": 0,
              "width": 2
            },
            {
              "id": "part",
              "label": {
                "key": "testertool.part_detected_label",
                "default": "Part detected:"
              },
              "message": "VACUUM_TELEMETRY",
              "canId": 325,
              "offset": 2,
              "width": 1,
              "format": "yes_no"
            }
          ]
        }
      ]
    }
  },
  {
    "id": 5,
    "name": "Drill / PCB Spindle (BL4260)",
    "category": "Shipped (v0.0)",
    "description": "High-RPM BLDC spindle with tachometer reading, dynamic electric braking and direction control. The speed order is motor power: the RPM figure is an estimate, not regulated.",
    "heroMetricLabel": "SPINDLE SPEED",
    "heroMetricUnit": "RPM",
    "defaultSetpoint": 12000,
    "minVal": 1000,
    "maxVal": 24000,
    "watchdogMs": 250,
    "pinsUsed": [
      "PA8 (PWM speed)",
      "PA3 (FGIN tachometer input)",
      "PA4 (FRIN direction)",
      "PB9 (brake)",
      "PB3 (endstop)"
    ],
    "features": [
      "Dynamic Braking",
      "Tachometer Reading",
      "Direction Switch",
      "Dedicated Brake Line"
    ],
    "iconFrames": [
      "DRILL_1",
      "DRILL_2",
      "DRILL_3",
      "DRILL_4"
    ],
    "kind": "actuator",
    "shortName": "Drill",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "key": "testertool.drill_title",
            "default": "Drill (0x140 / telemetry 0x147)"
          },
          "subtitle": {
            "key": "testertool.drill_subtitle",
            "default": "The command is resent while Active is checked; the board stops the drill 250 ms after the last one."
          },
          "controls": [
            {
              "id": "speed",
              "type": "range",
              "label": {
                "key": "testertool.speed_label",
                "default": "Speed ({{speed}})",
                "param": "speed"
              },
              "min": 0,
              "max": 255,
              "default": 0
            },
            {
              "id": "dir",
              "type": "select",
              "label": {
                "key": "testertool.direction_label",
                "default": "Direction"
              },
              "default": "cw",
              "options": [
                {
                  "value": "cw",
                  "label": {
                    "key": "testertool.clockwise",
                    "default": "Clockwise"
                  }
                },
                {
                  "value": "ccw",
                  "label": {
                    "key": "testertool.counter_clockwise",
                    "default": "Counter-clockwise"
                  }
                }
              ]
            }
          ],
          "actions": [
            {
              "type": "keepalive",
              "message": "DRILL_CMD",
              "canId": 320,
              "encoder": "drillCommand",
              "args": [
                "speed",
                "dir"
              ],
              "off_encoder": "drillStop",
              "description": "Drill command",
              "off_description": "Drill stop",
              "confirm": "drill",
              "watchdog_ms": 250
            },
            {
              "type": "stop",
              "label": {
                "key": "testertool.stop",
                "default": "Stop"
              },
              "message": "DRILL_CMD",
              "canId": 320,
              "encoder": "drillStop",
              "description": "Drill stop",
              "reset": [
                "speed"
              ]
            }
          ],
          "telemetry": [
            {
              "id": "rpm",
              "label": {
                "key": "testertool.rpm_label",
                "default": "RPM:"
              },
              "message": "DRILL_TELEMETRY",
              "canId": 327,
              "offset": 0,
              "width": 2
            },
            {
              "id": "endstop",
              "label": {
                "key": "testertool.endstop_label",
                "default": "Endstop:"
              },
              "message": "DRILL_TELEMETRY",
              "canId": 327,
              "offset": 2,
              "width": 1
            }
          ]
        }
      ]
    }
  },
  {
    "id": 6,
    "name": "Gimbal Gripper",
    "category": "Shipped (v0.0)",
    "description": "Gripper moved through the stepper interface for delicate objects.",
    "heroMetricLabel": "GRIP FORCE",
    "heroMetricUnit": "N",
    "defaultSetpoint": 3.5,
    "minVal": 0.2,
    "maxVal": 15,
    "pinsUsed": [
      "PB3 (STEP)",
      "PB5 (DIR)",
      "PB6 (driver enable)"
    ],
    "features": [
      "Stepper Drive"
    ],
    "iconFrames": [
      "GIMBAL_1",
      "GIMBAL_2",
      "GIMBAL_3",
      "GIMBAL_4"
    ],
    "kind": "motion",
    "shortName": "Gripper (Gimbal)",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "text": "{tool} (0x120)"
          },
          "subtitle": {
            "key": "testertool.motion_subtitle",
            "default": "One-shot move, no telemetry, no comms watchdog."
          },
          "controls": [
            {
              "id": "dir",
              "type": "select",
              "label": {
                "key": "testertool.direction_label",
                "default": "Direction"
              },
              "default": "fwd",
              "options": [
                {
                  "value": "fwd",
                  "label": {
                    "key": "testertool.forward",
                    "default": "Forward"
                  }
                },
                {
                  "value": "rev",
                  "label": {
                    "key": "testertool.reverse",
                    "default": "Reverse"
                  }
                }
              ]
            },
            {
              "id": "steps",
              "type": "number",
              "label": {
                "key": "testertool.steps_label",
                "default": "Steps"
              },
              "min": 1,
              "max": 4294967295,
              "default": 200
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.move",
                "default": "Move"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionMove",
              "args": [
                "dir",
                "steps"
              ],
              "description": "Move",
              "confirm": "motion"
            },
            {
              "type": "stop",
              "label": {
                "key": "testertool.stop",
                "default": "Stop"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionStop",
              "args": [
                "dir"
              ],
              "description": "Stop"
            }
          ]
        }
      ]
    }
  },
  {
    "id": 7,
    "name": "NEMA Heavy-Duty Gripper",
    "category": "Shipped (v0.0)",
    "description": "Mechanical jaw driven by a stepper motor for rigid clamping.",
    "heroMetricLabel": "CLAMP POSITION",
    "heroMetricUnit": "%",
    "defaultSetpoint": 80,
    "minVal": 0,
    "maxVal": 100,
    "pinsUsed": [
      "PB3 (STEP)",
      "PB5 (DIR)",
      "PB6 (driver enable)"
    ],
    "features": [
      "Stepper Drive"
    ],
    "iconFrames": [
      "NEMA_1",
      "NEMA_2",
      "NEMA_3",
      "NEMA_4"
    ],
    "kind": "motion",
    "shortName": "Gripper (NEMA)",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "text": "{tool} (0x120)"
          },
          "subtitle": {
            "key": "testertool.motion_subtitle",
            "default": "One-shot move, no telemetry, no comms watchdog."
          },
          "controls": [
            {
              "id": "dir",
              "type": "select",
              "label": {
                "key": "testertool.direction_label",
                "default": "Direction"
              },
              "default": "fwd",
              "options": [
                {
                  "value": "fwd",
                  "label": {
                    "key": "testertool.forward",
                    "default": "Forward"
                  }
                },
                {
                  "value": "rev",
                  "label": {
                    "key": "testertool.reverse",
                    "default": "Reverse"
                  }
                }
              ]
            },
            {
              "id": "steps",
              "type": "number",
              "label": {
                "key": "testertool.steps_label",
                "default": "Steps"
              },
              "min": 1,
              "max": 4294967295,
              "default": 200
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.move",
                "default": "Move"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionMove",
              "args": [
                "dir",
                "steps"
              ],
              "description": "Move",
              "confirm": "motion"
            },
            {
              "type": "stop",
              "label": {
                "key": "testertool.stop",
                "default": "Stop"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionStop",
              "args": [
                "dir"
              ],
              "description": "Stop"
            }
          ]
        }
      ]
    }
  },
  {
    "id": 8,
    "name": "AOI Camera Inspection Ring",
    "category": "Shipped (v0.0)",
    "description": "Optical inspection lighting with stroboscopic or continuous ring LED flash.",
    "heroMetricLabel": "FLASH POWER",
    "heroMetricUnit": "%",
    "defaultSetpoint": 100,
    "minVal": 0,
    "maxVal": 100,
    "pinsUsed": [
      "PB1 (LED ring data)",
      "PB3 (endstop)"
    ],
    "features": [
      "Stroboscopic Pulse (1 to 500 ms)",
      "RGB Ring Colour",
      "Endstop Input"
    ],
    "iconFrames": [
      "AOI_1",
      "AOI_2",
      "AOI_3",
      "AOI_4"
    ],
    "kind": "telemetry",
    "shortName": "AOI Inspection",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "key": "testertool.aoi_title",
            "default": "AOI Inspection (0x150 / telemetry 0x155)"
          },
          "subtitle": {
            "key": "testertool.aoi_subtitle",
            "default": "Ring color comes from the global 0x100 command - this only sets mode/strobe."
          },
          "controls": [
            {
              "id": "mode",
              "type": "select",
              "label": {
                "key": "testertool.ring_mode_label",
                "default": "Ring Mode"
              },
              "default": 0,
              "options": [
                {
                  "value": 0,
                  "label": {
                    "key": "testertool.mode_off",
                    "default": "Off"
                  }
                },
                {
                  "value": 1,
                  "label": {
                    "key": "testertool.mode_sync",
                    "default": "Synchronous strobe"
                  }
                },
                {
                  "value": 2,
                  "label": {
                    "key": "testertool.mode_fixed",
                    "default": "Fixed continuous"
                  }
                }
              ]
            },
            {
              "id": "period",
              "type": "number",
              "label": {
                "key": "testertool.strobe_period_label",
                "default": "Strobe period (ms)"
              },
              "min": 1,
              "max": 500,
              "default": 100
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.send",
                "default": "Send"
              },
              "message": "AOI_CMD",
              "canId": 336,
              "encoder": "aoiRingCommand",
              "args": [
                "mode",
                "period"
              ],
              "description": "AOI ring command"
            }
          ],
          "telemetry": [
            {
              "id": "endstop",
              "label": {
                "key": "testertool.endstop_label",
                "default": "Endstop:"
              },
              "message": "AOI_TELEMETRY",
              "canId": 341,
              "offset": 0,
              "width": 1
            }
          ]
        }
      ]
    }
  },
  {
    "id": 9,
    "name": "Engraving Laser Diode (10W)",
    "category": "Shipped (v0.0)",
    "description": "10W laser engraver/cutter with an interlock output and a 250ms CAN heartbeat watchdog shutdown.",
    "heroMetricLabel": "LASER POWER",
    "heroMetricUnit": "%",
    "defaultSetpoint": 0,
    "minVal": 0,
    "maxVal": 100,
    "watchdogMs": 250,
    "pinsUsed": [
      "PA8 (PWM laser modulation)",
      "PB9 (safety interlock output)",
      "PB3 (endstop)"
    ],
    "features": [
      "Communication Watchdog Cutoff",
      "PWM Power Scale",
      "Safety Interlock Output"
    ],
    "iconFrames": [
      "LASER_1",
      "LASER_2",
      "LASER_3",
      "LASER_4"
    ],
    "kind": "actuator",
    "shortName": "Laser Engraver",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "key": "testertool.laser_title",
            "default": "Laser Engraver (0x160 / telemetry 0x165)"
          },
          "notice": {
            "key": "testertool.laser_interlock_notice",
            "default": "Interlock must be armed for power to actually do anything (firmware-side gate)."
          },
          "controls": [
            {
              "id": "power",
              "type": "range",
              "label": {
                "key": "testertool.power_label",
                "default": "Power ({{power}})",
                "param": "power"
              },
              "min": 0,
              "max": 255,
              "default": 0
            },
            {
              "id": "interlock",
              "type": "checkbox",
              "label": {
                "key": "testertool.interlock_armed",
                "default": "Interlock Armed"
              },
              "default": false
            }
          ],
          "actions": [
            {
              "type": "keepalive",
              "message": "LASER_CMD",
              "canId": 352,
              "encoder": "laserCommand",
              "args": [
                "power",
                "interlock"
              ],
              "off_encoder": "laserOff",
              "description": "Laser power command",
              "off_description": "Laser off",
              "confirm": "laser",
              "watchdog_ms": 250
            }
          ],
          "telemetry": [
            {
              "id": "endstop",
              "label": {
                "key": "testertool.endstop_label",
                "default": "Endstop:"
              },
              "message": "LASER_TELEMETRY",
              "canId": 357,
              "offset": 0,
              "width": 1
            }
          ]
        }
      ]
    }
  },
  {
    "id": 10,
    "name": "3D Printing Hotend",
    "category": "Shipped (v0.0)",
    "description": "Full FDM hotend controller with PID heater, thermistor reader, extruder motor, and 25kHz tachometer-feedback cooling fan.",
    "heroMetricLabel": "NOZZLE TEMP",
    "heroMetricUnit": "°C",
    "defaultSetpoint": 215,
    "minVal": 20,
    "maxVal": 300,
    "watchdogMs": 250,
    "pinsUsed": [
      "PB0 (hotend NTC ADC)",
      "PA1 (heater MOSFET)",
      "PA8 (layer fan PWM)",
      "PA3 (layer fan tachometer)",
      "PA5 (hotend fan PWM)",
      "PA6 (hotend fan tachometer)",
      "PB3 (STEP) - extruder",
      "PB5 (DIR) - extruder",
      "PB6 (driver enable) - extruder"
    ],
    "features": [
      "PID Nozzle Control",
      "25kHz 4-Wire Fan Control",
      "Extruder Stepper Integration",
      "Thermal Runaway Protection"
    ],
    "iconFrames": [
      "PRINT_1",
      "PRINT_2",
      "PRINT_3",
      "PRINT_4"
    ],
    "kind": "actuator",
    "shortName": "3D Printer",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "key": "testertool.printer3d_nozzle_title",
            "default": "Nozzle Heater + Extruder (0x170, combined)"
          },
          "controls": [
            {
              "id": "temp",
              "type": "number",
              "label": {
                "key": "testertool.setpoint_0_300",
                "default": "Setpoint (0-300 C)"
              },
              "min": 0,
              "max": 300,
              "default": 200
            },
            {
              "id": "dir",
              "type": "select",
              "label": {
                "key": "testertool.extruder_direction_label",
                "default": "Extruder Direction"
              },
              "default": "fwd",
              "options": [
                {
                  "value": "fwd",
                  "label": {
                    "key": "testertool.forward",
                    "default": "Forward"
                  }
                },
                {
                  "value": "retract",
                  "label": {
                    "key": "testertool.retract",
                    "default": "Retract"
                  }
                }
              ]
            },
            {
              "id": "steps",
              "type": "number",
              "label": {
                "key": "testertool.steps_24bit_label",
                "default": "Steps (24-bit)"
              },
              "min": 0,
              "max": 16777215,
              "default": 0
            }
          ],
          "actions": [
            {
              "type": "keepalive",
              "message": "PRINTER_THERMAL_MOTION",
              "canId": 368,
              "encoder": "thermalMotion",
              "args": [
                "temp",
                "dir",
                0
              ],
              "off_encoder": "thermalMotionOff",
              "description": "3D printer nozzle+extruder command",
              "off_description": "3D printer nozzle+extruder command",
              "confirm": "heater",
              "confirm_value": "temp",
              "watchdog_ms": 250,
              "reset": [
                "steps"
              ]
            },
            {
              "type": "send",
              "label": {
                "key": "testertool.move_extruder_once",
                "default": "Move Extruder Once"
              },
              "message": "PRINTER_THERMAL_MOTION",
              "canId": 368,
              "encoder": "thermalMotion",
              "args": [
                "temp",
                "dir",
                "steps"
              ],
              "gate_first": true,
              "description": "3D printer nozzle+extruder command",
              "confirm": "motion"
            }
          ],
          "telemetry": [
            {
              "id": "hotend",
              "label": {
                "key": "testertool.hotend_label",
                "default": "Hotend:"
              },
              "message": "PRINTER_HOTEND_TELEMETRY",
              "canId": 373,
              "offset": 0,
              "width": 2,
              "unit": "C",
              "graph_max": 300
            }
          ]
        },
        {
          "title": {
            "key": "testertool.layer_fan_title",
            "default": "Layer fan (0x173 / telemetry 0x177)"
          },
          "controls": [
            {
              "id": "layer",
              "type": "range",
              "label": {
                "key": "testertool.layer_fan_label",
                "default": "Layer fan ({{power}})",
                "param": "power"
              },
              "min": 0,
              "max": 255,
              "default": 0
            }
          ],
          "actions": [
            {
              "type": "keepalive",
              "message": "PRINTER_LAYERFAN_CMD",
              "canId": 371,
              "encoder": "powerByte",
              "args": [
                "layer"
              ],
              "off_encoder": "powerOff",
              "description": "Layer fan power",
              "off_description": "Layer fan off",
              "watchdog_ms": 1000,
              "interval_ms": 400
            }
          ],
          "telemetry": [
            {
              "id": "layer_rpm",
              "label": {
                "key": "testertool.rpm_label",
                "default": "RPM:"
              },
              "message": "PRINTER_LAYERFAN_RPM",
              "canId": 375,
              "offset": 0,
              "width": 2
            }
          ]
        },
        {
          "title": {
            "key": "testertool.hotend_fan_title",
            "default": "Hotend fan (0x178 / telemetry 0x179)"
          },
          "subtitle": {
            "key": "testertool.no_watchdog_note",
            "default": "One-shot, no watchdog (stall detector)."
          },
          "controls": [
            {
              "id": "hotend_fan",
              "type": "range",
              "label": {
                "key": "testertool.hotend_fan_label",
                "default": "Hotend fan ({{power}})",
                "param": "power"
              },
              "min": 0,
              "max": 255,
              "default": 0
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.send",
                "default": "Send"
              },
              "message": "PRINTER_HOTENDFAN_CMD",
              "canId": 376,
              "encoder": "powerByte",
              "args": [
                "hotend_fan"
              ],
              "description": "Hotend fan power"
            }
          ],
          "telemetry": [
            {
              "id": "hotend_rpm",
              "label": {
                "key": "testertool.rpm_label",
                "default": "RPM:"
              },
              "message": "PRINTER_HOTENDFAN_RPM",
              "canId": 377,
              "offset": 0,
              "width": 2
            }
          ]
        }
      ]
    }
  },
  {
    "id": 11,
    "name": "3D Scanner Contact Probe",
    "category": "Shipped (v0.0)",
    "description": "Ultra-fast hardware interrupt digitizing probe (EXTI) for surface height mapping and point cloud generation.",
    "heroMetricLabel": "TRIGGER COUNT",
    "heroMetricUnit": "pts",
    "defaultSetpoint": 0,
    "minVal": 0,
    "maxVal": 99999,
    "pinsUsed": [
      "PB3 (probe input, EXTI3)"
    ],
    "features": [
      "Hardware Interrupt Input",
      "Debounce Filter",
      "Impact Counter"
    ],
    "iconFrames": [
      "PROBE_1",
      "PROBE_2",
      "PROBE_3",
      "PROBE_4"
    ],
    "kind": "telemetry",
    "shortName": "Scan Probe",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "key": "testertool.scan_probe_title",
            "default": "Scan Probe (0x095, event-driven)"
          },
          "subtitle": {
            "key": "testertool.scan_probe_subtitle",
            "default": "Max-priority ID - purely passive, no command to send."
          },
          "telemetry": [
            {
              "id": "impacts",
              "label": {
                "key": "testertool.impacts_label",
                "default": "Impacts this session:"
              },
              "message": "IMPACT_EVENT",
              "canId": 149,
              "offset": 0,
              "width": 1,
              "format": "count",
              "match": 1
            },
            {
              "id": "last",
              "label": {
                "key": "testertool.last_impact_label",
                "default": "Last impact:"
              },
              "message": "IMPACT_EVENT",
              "canId": 149,
              "offset": 0,
              "width": 1,
              "format": "last_seen",
              "match": 1
            }
          ]
        }
      ]
    }
  },
  {
    "id": 12,
    "name": "SMT Pick & Place Head",
    "category": "Expansion (v0.1)",
    "description": "Rotary A-axis alignment motor for rotating SMT components precisely before placement onto PCB pads.",
    "heroMetricLabel": "A-AXIS ANGLE",
    "heroMetricUnit": "°",
    "defaultSetpoint": 0,
    "minVal": -180,
    "maxVal": 180,
    "pinsUsed": [
      "PB3 (STEP)",
      "PB5 (DIR)",
      "PB6 (driver enable)"
    ],
    "features": [
      "Rotary A-Axis Stepper"
    ],
    "iconFrames": [
      "PNP_1",
      "PNP_2",
      "PNP_3",
      "PNP_4"
    ],
    "kind": "motion",
    "shortName": "SMT Pick & Place",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "text": "{tool} (0x120)"
          },
          "subtitle": {
            "key": "testertool.motion_subtitle",
            "default": "One-shot move, no telemetry, no comms watchdog."
          },
          "controls": [
            {
              "id": "dir",
              "type": "select",
              "label": {
                "key": "testertool.direction_label",
                "default": "Direction"
              },
              "default": "fwd",
              "options": [
                {
                  "value": "fwd",
                  "label": {
                    "key": "testertool.forward",
                    "default": "Forward"
                  }
                },
                {
                  "value": "rev",
                  "label": {
                    "key": "testertool.reverse",
                    "default": "Reverse"
                  }
                }
              ]
            },
            {
              "id": "steps",
              "type": "number",
              "label": {
                "key": "testertool.steps_label",
                "default": "Steps"
              },
              "min": 1,
              "max": 4294967295,
              "default": 200
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.move",
                "default": "Move"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionMove",
              "args": [
                "dir",
                "steps"
              ],
              "description": "Move",
              "confirm": "motion"
            },
            {
              "type": "stop",
              "label": {
                "key": "testertool.stop",
                "default": "Stop"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionStop",
              "args": [
                "dir"
              ],
              "description": "Stop"
            }
          ]
        }
      ]
    }
  },
  {
    "id": 13,
    "name": "Heavy-Duty Electromagnet",
    "category": "Expansion (v0.1)",
    "description": "On/off electromagnetic pickup for ferromagnetic parts.",
    "heroMetricLabel": "COIL (ABOVE 0 = ON)",
    "heroMetricUnit": "%",
    "defaultSetpoint": 50,
    "minVal": 0,
    "maxVal": 100,
    "pinsUsed": [
      "PA1 (coil MOSFET, on/off)"
    ],
    "features": [
      "On/Off Coil Drive",
      "Optional Release on Communication Loss"
    ],
    "iconFrames": [
      "MAG_1",
      "MAG_2",
      "MAG_3",
      "MAG_4"
    ],
    "kind": "actuator",
    "shortName": "Electromagnet",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "key": "testertool.electromagnet_title",
            "default": "Electromagnet (0x1B0)"
          },
          "subtitle": {
            "key": "testertool.electromagnet_subtitle",
            "default": "Latched digital command - no comms watchdog by design (see CANBUS.TXT note on 0x1B0)."
          },
          "actions": [
            {
              "type": "latched",
              "label": {
                "key": "testertool.energize",
                "default": "Energize"
              },
              "message": "ELECTROMAGNET_CMD",
              "canId": 432,
              "encoder": "electromagnetCommand",
              "description_on": "Electromagnet ON",
              "description_off": "Electromagnet OFF"
            }
          ]
        }
      ]
    }
  },
  {
    "id": 14,
    "name": "Spot Welder Head",
    "category": "Expansion (v0.1)",
    "description": "Timed pulse spot welder for battery pack nickel strips, fired only on contact.",
    "heroMetricLabel": "PULSE TIME",
    "heroMetricUnit": "ms",
    "defaultSetpoint": 15,
    "minVal": 1,
    "maxVal": 2000,
    "pinsUsed": [
      "PA1 (weld pulse output)",
      "PB3 (contact sensor)"
    ],
    "features": [
      "Timed Weld Pulse",
      "Contact Safety Gating"
    ],
    "iconFrames": [
      "WELD_1",
      "WELD_2",
      "WELD_3",
      "WELD_4"
    ],
    "kind": "actuator",
    "shortName": "Spot Welder",
    "expansionBoard": "recommended",
    "panel": {
      "sections": [
        {
          "title": {
            "text": "Spot Welder (0x1C0)"
          },
          "subtitle": {
            "key": "testertool.weld_subtitle_gated",
            "default": "Requires the contact sensor to be satisfied (firmware-side gate)."
          },
          "controls": [
            {
              "id": "ms",
              "type": "number",
              "label": {
                "key": "testertool.pulse_duration_label",
                "default": "Pulse duration (1-{{max}} ms)"
              },
              "min": 1,
              "max": 2000,
              "default": 200
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.fire_pulse",
                "default": "Fire Pulse"
              },
              "message": "SPOT_WELD_CMD",
              "canId": 448,
              "encoder": "weldFire",
              "args": [
                "ms"
              ],
              "description": "Spot Welder (0x1C0) fire",
              "confirm": "weld"
            }
          ]
        }
      ]
    }
  },
  {
    "id": 15,
    "name": "Conformal Coating Airbrush",
    "category": "Expansion (v0.1)",
    "description": "Identification profile of a conformal coating airbrush: the spray valve is driven by the robot mainboard, not by this board.",
    "heroMetricLabel": "ATOMIZER AIR",
    "heroMetricUnit": "PSI",
    "defaultSetpoint": 25,
    "minVal": 5,
    "maxVal": 60,
    "pinsUsed": [
      "No pin of this board (identification only)"
    ],
    "features": [
      "Tool Identification Only"
    ],
    "iconFrames": [
      "AIR_1",
      "AIR_2",
      "AIR_3",
      "AIR_4"
    ],
    "kind": "external",
    "shortName": "Conformal Coating",
    "expansionBoard": "none"
  },
  {
    "id": 16,
    "name": "Large Vacuum Suction Array",
    "category": "Expansion (v0.1)",
    "description": "Multi-cup suction array head moved through the stepper interface for unpopulated FR4 panels.",
    "heroMetricLabel": "PANEL VACUUM",
    "heroMetricUnit": "kPa",
    "defaultSetpoint": -80,
    "minVal": -95,
    "maxVal": 0,
    "pinsUsed": [
      "PB3 (STEP)",
      "PB5 (DIR)",
      "PB6 (driver enable)"
    ],
    "features": [
      "Shared Stepper Motion"
    ],
    "iconFrames": [
      "VACARRAY_1",
      "VACARRAY_2",
      "VACARRAY_3",
      "VACARRAY_4"
    ],
    "kind": "motion",
    "shortName": "Vacuum Gripper (LG)",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "text": "{tool} (0x120)"
          },
          "subtitle": {
            "key": "testertool.motion_subtitle",
            "default": "One-shot move, no telemetry, no comms watchdog."
          },
          "controls": [
            {
              "id": "dir",
              "type": "select",
              "label": {
                "key": "testertool.direction_label",
                "default": "Direction"
              },
              "default": "fwd",
              "options": [
                {
                  "value": "fwd",
                  "label": {
                    "key": "testertool.forward",
                    "default": "Forward"
                  }
                },
                {
                  "value": "rev",
                  "label": {
                    "key": "testertool.reverse",
                    "default": "Reverse"
                  }
                }
              ]
            },
            {
              "id": "steps",
              "type": "number",
              "label": {
                "key": "testertool.steps_label",
                "default": "Steps"
              },
              "min": 1,
              "max": 4294967295,
              "default": 200
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.move",
                "default": "Move"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionMove",
              "args": [
                "dir",
                "steps"
              ],
              "description": "Move",
              "confirm": "motion"
            },
            {
              "type": "stop",
              "label": {
                "key": "testertool.stop",
                "default": "Stop"
              },
              "message": "MOTION_CMD",
              "canId": 288,
              "encoder": "motionStop",
              "args": [
                "dir"
              ],
              "description": "Stop"
            }
          ]
        }
      ]
    }
  },
  {
    "id": 17,
    "name": "Functional Flying-Probe Tester",
    "category": "Expansion (v0.1)",
    "description": "High-precision electrical probe testing with 16-bit ADS1115 ADC reading on Advanced Expansion Board for board testing.",
    "heroMetricLabel": "MEASURED VOLT",
    "heroMetricUnit": "V",
    "defaultSetpoint": 3.3,
    "minVal": 0,
    "maxVal": 36,
    "pinsUsed": [
      "PB3 (digital input)",
      "Expansion I2C (ADS1115 16-bit ADC)"
    ],
    "features": [
      "16-bit ADC (expansion board)",
      "Voltage Reading"
    ],
    "iconFrames": [
      "TESTER_1",
      "TESTER_2",
      "TESTER_3",
      "TESTER_4"
    ],
    "kind": "telemetry",
    "shortName": "Flying Probe",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "key": "testertool.flying_probe_basic_title",
            "default": "Basic (0x243, onboard ADC)"
          },
          "subtitle": {
            "key": "testertool.flying_probe_basic_subtitle",
            "default": "Passive telemetry, no command."
          },
          "telemetry": [
            {
              "id": "raw",
              "label": {
                "key": "testertool.raw_label",
                "default": "Raw:"
              },
              "message": "FLYING_PROBE_BASIC",
              "canId": 579,
              "offset": 0,
              "width": 2
            }
          ]
        },
        {
          "title": {
            "key": "testertool.flying_probe_advanced_title",
            "default": "Advanced (ADS1115, 0x240/0x241/0x242)"
          },
          "controls": [
            {
              "id": "config",
              "type": "hex",
              "label": {
                "key": "testertool.config_register_label",
                "default": "Config register (hex)"
              },
              "default": "8583"
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.send",
                "default": "Send"
              },
              "message": "ADS1115_CONFIG",
              "canId": 576,
              "encoder": "adsConfig",
              "args": [
                "config"
              ],
              "description": "ADS1115 config"
            },
            {
              "type": "send",
              "label": {
                "key": "testertool.trigger_conversion",
                "default": "Trigger Conversion"
              },
              "message": "ADS1115_TRIGGER",
              "canId": 577,
              "encoder": "emptyFrame",
              "description": "Trigger conversion"
            },
            {
              "type": "query",
              "label": {
                "key": "testertool.read_result",
                "default": "Read Result"
              },
              "message": "ADS1115_RESULT",
              "canId": 578,
              "timeout_ms": 1000,
              "description": "Read ADS1115 result",
              "result": {
                "offset": 0,
                "width": 2,
                "signed": true
              }
            }
          ]
        }
      ]
    }
  },
  {
    "id": 18,
    "name": "UV Curing Lamp Head",
    "category": "Expansion (v0.1)",
    "description": "UV LED head for curing optical adhesives and solder mask touch-ups.",
    "heroMetricLabel": "UV INTENSITY",
    "heroMetricUnit": "%",
    "defaultSetpoint": 80,
    "minVal": 0,
    "maxVal": 100,
    "watchdogMs": 250,
    "pinsUsed": [
      "PA8 (PWM UV intensity)"
    ],
    "features": [
      "PWM Intensity",
      "Communication Watchdog Cutoff"
    ],
    "iconFrames": [
      "UV_1",
      "UV_2",
      "UV_3",
      "UV_4"
    ],
    "kind": "actuator",
    "shortName": "UV Curing",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "key": "testertool.uv_curing_title",
            "default": "UV Curing (0x1D0)"
          },
          "subtitle": {
            "key": "testertool.uv_curing_subtitle",
            "default": "Shares TIM1_CH1 with the laser - same 250ms watchdog."
          },
          "controls": [
            {
              "id": "power",
              "type": "range",
              "label": {
                "key": "testertool.power_label",
                "default": "Power ({{power}})",
                "param": "power"
              },
              "min": 0,
              "max": 255,
              "default": 0
            }
          ],
          "actions": [
            {
              "type": "keepalive",
              "message": "UV_CURING_CMD",
              "canId": 464,
              "encoder": "powerByte",
              "args": [
                "power"
              ],
              "off_encoder": "powerOff",
              "description": "UV curing power",
              "off_description": "UV curing off",
              "confirm": "uv",
              "watchdog_ms": 250
            }
          ]
        }
      ]
    }
  },
  {
    "id": 19,
    "name": "Hot Air Rework Nozzle",
    "category": "Expansion (v0.1)",
    "description": "Full hot-air SMD reflow nozzle with high-temperature ceramic heater PID and turbine blower control.",
    "heroMetricLabel": "AIR TEMP",
    "heroMetricUnit": "°C",
    "defaultSetpoint": 350,
    "minVal": 100,
    "maxVal": 445,
    "watchdogMs": 250,
    "pinsUsed": [
      "PA0 (thermocouple ADC)",
      "PA1 (heater MOSFET)",
      "PA8 (blower PWM)"
    ],
    "features": [
      "PID Temperature Hold",
      "Airflow Rate Regulation"
    ],
    "iconFrames": [
      "HOTAIR_1",
      "HOTAIR_2",
      "HOTAIR_3",
      "HOTAIR_4"
    ],
    "kind": "actuator",
    "shortName": "Hot Air Rework",
    "expansionBoard": "none",
    "panel": {
      "sections": [
        {
          "title": {
            "key": "testertool.hotair_title",
            "default": "Hot Air Rework (0x1E0, telemetry shared with 0x135)"
          },
          "controls": [
            {
              "id": "temp",
              "type": "number",
              "label": {
                "key": "testertool.setpoint_0_445",
                "default": "Setpoint (0-445 C)"
              },
              "min": 0,
              "max": 445,
              "default": 200
            },
            {
              "id": "blower",
              "type": "range",
              "label": {
                "key": "testertool.blower_label",
                "default": "Blower ({{power}})",
                "param": "power"
              },
              "min": 0,
              "max": 255,
              "default": 0
            }
          ],
          "actions": [
            {
              "type": "keepalive",
              "message": "HOTAIR_CMD",
              "canId": 480,
              "encoder": "hotAirCommand",
              "args": [
                "temp",
                "blower"
              ],
              "off_encoder": "hotAirOff",
              "description": "Hot air rework command",
              "off_description": "Hot air rework off",
              "confirm": "heater",
              "confirm_value": "temp",
              "watchdog_ms": 250
            }
          ],
          "telemetry": [
            {
              "id": "live",
              "label": {
                "key": "testertool.live_label",
                "default": "Live:"
              },
              "message": "SOLDER_TELEMETRY",
              "canId": 309,
              "offset": 0,
              "width": 2,
              "unit": "C",
              "graph_max": 450
            }
          ]
        }
      ]
    }
  },
  {
    "id": 20,
    "name": "Pneumatic Press-Fit Inserter",
    "category": "Expansion (v0.1)",
    "description": "Identification profile of a press-fit inserter: the cylinder is driven by the robot mainboard, not by this board.",
    "heroMetricLabel": "PRESS FORCE",
    "heroMetricUnit": "N",
    "defaultSetpoint": 250,
    "minVal": 10,
    "maxVal": 1000,
    "pinsUsed": [
      "No pin of this board (identification only)"
    ],
    "features": [
      "Tool Identification Only"
    ],
    "iconFrames": [
      "PRESS_1",
      "PRESS_2",
      "PRESS_3",
      "PRESS_4"
    ],
    "kind": "external",
    "shortName": "Press-Fit Inserter",
    "expansionBoard": "none"
  },
  {
    "id": 21,
    "name": "Wire Stripper & Crimper",
    "category": "Expansion (v0.1)",
    "description": "Crimping actuator driven by the expansion board TMC5160A stepper driver (10 A design aim) for wiring harness assembly.",
    "heroMetricLabel": "CRIMP CYCLE",
    "heroMetricUnit": "mm",
    "defaultSetpoint": 4.2,
    "minVal": 0.5,
    "maxVal": 8,
    "pinsUsed": [
      "PB12 (expansion STEP)",
      "PB13 (expansion DIR)",
      "PB14 (expansion enable)",
      "PC15 (DIAG0)",
      "Expansion SPI (TMC5160A, 10 A design aim)"
    ],
    "features": [
      "Expansion Stepper Driver (10 A design aim)",
      "DIAG0 Stall Input"
    ],
    "iconFrames": [
      "CRIMP_1",
      "CRIMP_2",
      "CRIMP_3",
      "CRIMP_4"
    ],
    "kind": "motion",
    "shortName": "Crimping Actuator",
    "expansionBoard": "required",
    "panel": {
      "sections": [
        {
          "title": {
            "text": "{tool} (0x1F0)"
          },
          "subtitle": {
            "key": "testertool.motion_subtitle",
            "default": "One-shot move, no telemetry, no comms watchdog."
          },
          "controls": [
            {
              "id": "dir",
              "type": "select",
              "label": {
                "key": "testertool.direction_label",
                "default": "Direction"
              },
              "default": "fwd",
              "options": [
                {
                  "value": "fwd",
                  "label": {
                    "key": "testertool.forward",
                    "default": "Forward"
                  }
                },
                {
                  "value": "rev",
                  "label": {
                    "key": "testertool.reverse",
                    "default": "Reverse"
                  }
                }
              ]
            },
            {
              "id": "steps",
              "type": "number",
              "label": {
                "key": "testertool.steps_label",
                "default": "Steps"
              },
              "min": 1,
              "max": 4294967295,
              "default": 200
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.move",
                "default": "Move"
              },
              "message": "CRIMPING_CMD",
              "canId": 496,
              "encoder": "motionMove",
              "args": [
                "dir",
                "steps"
              ],
              "description": "Move",
              "confirm": "motion"
            },
            {
              "type": "stop",
              "label": {
                "key": "testertool.stop",
                "default": "Stop"
              },
              "message": "CRIMPING_CMD",
              "canId": 496,
              "encoder": "motionStop",
              "args": [
                "dir"
              ],
              "description": "Stop"
            }
          ]
        }
      ]
    }
  },
  {
    "id": 22,
    "name": "PCB Thermal Inspection (MLX90640)",
    "category": "Expansion (v0.1)",
    "description": "32x24 pixel IR thermal imaging camera (MLX90640) on Advanced Expansion Board for identifying shorted PCB components.",
    "heroMetricLabel": "MAX BOARD TEMP",
    "heroMetricUnit": "°C",
    "defaultSetpoint": 45,
    "minVal": 15,
    "maxVal": 150,
    "pinsUsed": [
      "Expansion I2C (MLX90640, directly or through the slave chip)"
    ],
    "features": [
      "32x24 IR Matrix Heatmap"
    ],
    "iconFrames": [
      "THERM_1",
      "THERM_2",
      "THERM_3",
      "THERM_4"
    ],
    "kind": "telemetry",
    "shortName": "Thermal Inspection",
    "expansionBoard": "required",
    "panel": {
      "sections": [
        {
          "title": {
            "key": "testertool.thermal_title",
            "default": "Thermal Inspection (0x250/0x251/0x254/0x255)"
          },
          "subtitle": {
            "key": "testertool.thermal_subtitle",
            "default": "32x24 calibrated thermal image, pulled 48 chunks x 4 frames sequentially - no streaming mode."
          },
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.trigger_capture",
                "default": "Trigger Capture"
              },
              "message": "THERMAL_TRIGGER",
              "canId": 592,
              "encoder": "emptyFrame",
              "description": "Trigger thermal capture"
            },
            {
              "type": "query",
              "label": {
                "key": "testertool.check_status",
                "default": "Check Status"
              },
              "message": "THERMAL_STATUS",
              "canId": 593,
              "timeout_ms": 1000,
              "description": "Query thermal status",
              "result": {
                "offset": 0,
                "width": 1,
                "states": [
                  {
                    "value": 0,
                    "label": {
                      "key": "testertool.status_idle",
                      "default": "Idle"
                    }
                  },
                  {
                    "value": 1,
                    "label": {
                      "key": "testertool.status_busy",
                      "default": "Busy"
                    }
                  },
                  {
                    "value": 2,
                    "label": {
                      "key": "testertool.status_ready",
                      "default": "Ready"
                    }
                  },
                  {
                    "value": 255,
                    "label": {
                      "key": "testertool.status_error",
                      "default": "Error"
                    }
                  }
                ]
              }
            },
            {
              "type": "image",
              "label": {
                "key": "testertool.read_thermal_image",
                "default": "Read Thermal Image"
              },
              "message": "THERMAL_CAL_CHUNK_REQ",
              "canId": 596,
              "response": "THERMAL_CAL_CHUNK",
              "respCanId": 597,
              "timeout_ms": 300,
              "description": "Request thermal chunk",
              "chunks": 48,
              "frames_per_chunk": 4,
              "columns": 32,
              "scale": 100,
              "max_value": 100,
              "progress": {
                "key": "testertool.reading_progress",
                "default": "Reading... {{pct}}%"
              },
              "error": {
                "key": "testertool.thermal_read_failed",
                "default": "Reading the thermal image failed: {{message}}"
              }
            }
          ]
        }
      ]
    }
  },
  {
    "id": 23,
    "name": "Solder Paste Jetting Valve",
    "category": "Expansion (v0.1)",
    "description": "Solder paste jetting valve timed by the PWM of the expansion slave chip.",
    "heroMetricLabel": "JET FREQ",
    "heroMetricUnit": "Hz",
    "defaultSetpoint": 150,
    "minVal": 10,
    "maxVal": 255,
    "pinsUsed": [
      "Expansion I2C (PWM of the slave chip)"
    ],
    "features": [
      "Sub-millisecond Local PWM"
    ],
    "iconFrames": [
      "JET_1",
      "JET_2",
      "JET_3",
      "JET_4"
    ],
    "kind": "actuator",
    "shortName": "Paste Jetting",
    "expansionBoard": "required",
    "panel": {
      "sections": [
        {
          "title": {
            "key": "testertool.paste_pwm_title",
            "default": "PWM Config (0x230)"
          },
          "controls": [
            {
              "id": "channel",
              "type": "number",
              "label": {
                "key": "testertool.channel_label",
                "default": "Channel (0-3)"
              },
              "min": 0,
              "max": 3,
              "default": 0
            },
            {
              "id": "freq",
              "type": "number",
              "label": {
                "key": "testertool.frequency_label",
                "default": "Frequency (Hz)"
              },
              "min": 1,
              "max": 65535,
              "default": 1000
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.configure",
                "default": "Configure"
              },
              "message": "PASTE_JETTING_CONFIG",
              "canId": 560,
              "encoder": "pasteJettingConfig",
              "args": [
                "channel",
                "freq"
              ],
              "description": "Paste jetting config"
            }
          ]
        },
        {
          "title": {
            "key": "testertool.paste_fire_title",
            "default": "Fire Pulse (0x231)"
          },
          "subtitle": {
            "key": "testertool.paste_fire_subtitle",
            "default": "Reuses the last-configured channel."
          },
          "controls": [
            {
              "id": "duty",
              "type": "number",
              "label": {
                "key": "testertool.duty_label",
                "default": "Duty (%)"
              },
              "min": 0,
              "max": 100,
              "default": 50
            },
            {
              "id": "pulse",
              "type": "number",
              "label": {
                "key": "testertool.duration_ms_label",
                "default": "Duration (ms)"
              },
              "min": 1,
              "max": 255,
              "default": 50
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.fire_pulse",
                "default": "Fire Pulse"
              },
              "message": "PASTE_JETTING_PULSE",
              "canId": 561,
              "encoder": "pasteJettingPulse",
              "args": [
                "channel",
                "duty",
                "pulse"
              ],
              "description": "Paste jetting pulse",
              "confirm": "paste"
            }
          ]
        }
      ]
    }
  },
  {
    "id": 24,
    "name": "Ultrasonic Plastic Welder",
    "category": "Expansion (v0.1)",
    "description": "Timed pulse output for an external ultrasonic welding generator.",
    "heroMetricLabel": "WELD TIME",
    "heroMetricUnit": "ms",
    "defaultSetpoint": 400,
    "minVal": 50,
    "maxVal": 2000,
    "pinsUsed": [
      "PA1 (weld pulse output)"
    ],
    "features": [
      "Timed Weld Pulse"
    ],
    "iconFrames": [
      "SONIC_1",
      "SONIC_2",
      "SONIC_3",
      "SONIC_4"
    ],
    "kind": "actuator",
    "shortName": "Ultrasonic Welder",
    "expansionBoard": "recommended",
    "panel": {
      "sections": [
        {
          "title": {
            "text": "Ultrasonic Welder (0x200)"
          },
          "subtitle": {
            "key": "testertool.weld_subtitle_ungated",
            "default": "No contact-sensor gate."
          },
          "controls": [
            {
              "id": "ms",
              "type": "number",
              "label": {
                "key": "testertool.pulse_duration_label",
                "default": "Pulse duration (1-{{max}} ms)"
              },
              "min": 1,
              "max": 2000,
              "default": 200
            }
          ],
          "actions": [
            {
              "type": "send",
              "label": {
                "key": "testertool.fire_pulse",
                "default": "Fire Pulse"
              },
              "message": "ULTRASONIC_WELD_CMD",
              "canId": 512,
              "encoder": "weldFire",
              "args": [
                "ms"
              ],
              "description": "Ultrasonic Welder (0x200) fire",
              "confirm": "weld"
            }
          ]
        }
      ]
    }
  }
];
