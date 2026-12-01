/*
 * RCA Report Builder settings. Edit this file in GitHub to change things for everyone.
 *
 * columns : every column the tool reads. "header" is the name shown in error
 *           messages; "aliases" are other spellings that are also accepted.
 *           Capitals, spaces, dots and brackets are ignored when matching.
 *           "required": true  -> the file is rejected if the column is missing.
 *
 * excluded_rca_values : tickets whose RCA Remarks is one of these (or empty) are
 *           ignored completely - they appear on no slide and in no figure.
 *
 * How the RCA section is built (one fishbone per module):
 *   1. Only L1 / L2 tickets are used when a Service Level column exists
 *      (a value counts if it starts with one of service_levels_included).
 *   2. Tickets whose RCA Remarks is N/A are left out completely.
 *   3. Every module gets ONE fishbone:
 *        - the bones show the module's RCA remarks as short factors; a remark that
 *          repeats (same or similar wording) is shown ONCE
 *        - the head (EFFECT) lists the module's issue effects, each once, most common
 *          first, up to max_effects_at_head (the rest are in the speaker notes)
 *   4. The fishbone is followed by the module's issue log: one row per issue with
 *      Count (occurrences), Ref IDs, Build No (versions), Factors and Effect.
 *   min_tickets_for_module_slides: modules with fewer tickets share one
 *      "Other modules" issue log instead (1 = every module gets its own slides).
 *   module_order: "excel" (order in the sheet) or "count" (most tickets first).
 *
 * Optional columns add figures when present:
 *   Status (Ticket) -> "Total No of Tickets Closed" (closed_status_values)
 *   Engg Involved   -> "Assigned to Engineering" + the Engg Team slide (engg_yes_values)
 *   Ticket Type     -> "Top 10 Ticket Types" slide
 *   Assigned Team   -> engineering tickets split by team
 *   Created Time    -> reporting period on the title slide
 *
 * Keywords: "word" matches the whole word or phrase, "word*" anything starting
 * with it. The bone with most keyword hits wins; no hit -> "Others".
 */
window.FISHBONE_CONFIG = {
  "columns": {
    "id": {
      "header": "Ticket ID",
      "required": true,
      "aliases": [
        "Ticket Id (Ticket)",
        "Request ID",
        "Ticket No"
      ]
    },
    "description": {
      "header": "Ticket Description",
      "required": true,
      "aliases": [
        "Description",
        "Subject"
      ]
    },
    "module": {
      "header": "Modules",
      "required": true,
      "aliases": [
        "Module"
      ]
    },
    "remarks": {
      "header": "RCA Remarks",
      "required": true,
      "aliases": [
        "RCA",
        "Root Cause"
      ]
    },
    "version": {
      "header": "Product Version",
      "required": true,
      "aliases": [
        "Version",
        "Build No"
      ]
    },
    "account": {
      "header": "Account Name (Ticket)",
      "required": true,
      "aliases": [
        "Account Name",
        "Customer",
        "Customer Name"
      ]
    },
    "effect": {
      "header": "Issue Effect",
      "required": true,
      "aliases": [
        "Effect",
        "Issue Impact",
        "Impact"
      ]
    },
    "status": {
      "header": "Status (Ticket)",
      "required": false,
      "aliases": [
        "Status",
        "Ticket Status"
      ]
    },
    "service_level": {
      "header": "Service Level",
      "required": false,
      "aliases": [
        "Service Level (Ticket)",
        "Support Level",
        "Level"
      ]
    },
    "engg": {
      "header": "Engg Involved",
      "required": false,
      "aliases": [
        "Engg. Involved",
        "Engineering Involved",
        "Engg Involvement",
        "Engg Involved (Ticket)"
      ]
    },
    "type": {
      "header": "Ticket Type",
      "required": false,
      "aliases": [
        "Type",
        "Request Type",
        "Issue Type",
        "Ticket Type (Ticket)"
      ]
    },
    "team": {
      "header": "Assigned Team",
      "required": false,
      "aliases": [
        "Engg Team",
        "Team"
      ]
    },
    "created": {
      "header": "Created Time",
      "required": false,
      "aliases": [
        "Created Time (Ticket)",
        "Created Date",
        "Created On",
        "Created"
      ]
    }
  },
  "excluded_rca_values": [
    "N/A",
    "NA",
    "N.A",
    "N.A.",
    "Not Applicable",
    "nan",
    "none",
    "-",
    "--",
    "."
  ],
  "service_levels_included": [
    "Level 1",
    "Level 2",
    "L1",
    "L2"
  ],
  "closed_status_values": [
    "Closed"
  ],
  "engg_yes_values": [
    "Yes",
    "Y",
    "True",
    "1"
  ],
  "deck_title": "RCA : Root Cause Analysis and Tickets Statistics",
  "top_modules": 10,
  "top_customers": 10,
  "top_ticket_types": 10,
  "top_versions": 8,
  "issue_log_rows_height": 3.55,
  "module_order": "excel",
  "min_tickets_for_module_slides": 1,
  "max_effects_at_head": 3,
  "show_factor_counts": false,
  "reference_image_size": [
    1120,
    633
  ],
  "title_box": [
    225,
    38,
    820,
    56
  ],
  "recurrence_box": [
    225,
    94,
    400,
    30
  ],
  "effect_box": [
    878,
    474,
    236,
    150
  ],
  "effect_not_given": "Effect not specified",
  "max_items_per_bone": 3,
  "max_versions": 3,
  "fallback_category": "Others",
  "categories": [
    {
      "name": "ESDE",
      "color": "3A6B35",
      "label_on_image": true,
      "keywords": [
        "esde"
      ],
      "text_box": [
        540,
        420,
        128,
        165
      ]
    },
    {
      "name": "Package",
      "color": "C00000",
      "label_on_image": true,
      "keywords": [
        "msi",
        "pnp",
        "package*",
        "packaging",
        "setup file",
        "patch file"
      ],
      "text_box": [
        205,
        232,
        118,
        148
      ]
    },
    {
      "name": "System Environment",
      "color": "C00000",
      "label_on_image": true,
      "keywords": [
        "windows",
        "operating system",
        "browser*",
        "chrome",
        "edge",
        "firefox",
        "antivirus",
        "firewall",
        "network*",
        "proxy",
        ".net",
        "framework",
        "citrix",
        "vdi",
        "environment",
        "memory",
        "ram",
        "disk",
        "dpi",
        "machine",
        "down",
        "server*",
        "outage",
        "one drive",
        "onedrive",
        "sync*",
        "shared path",
        "repo",
        "access denied",
        "timed out",
        "timeout",
        "session*",
        "maintenance",
        "third party app*",
        "exe",
        "*.exe"
      ],
      "text_box": [
        205,
        400,
        118,
        160
      ]
    },
    {
      "name": "Installation",
      "color": "1A1A8C",
      "label_on_image": true,
      "keywords": [
        "install*",
        "uninstall*",
        "reinstall*",
        "permission*",
        "admin right*",
        "administrator",
        "registry",
        "deploy*",
        "setup"
      ],
      "text_box": [
        345,
        185,
        120,
        190
      ]
    },
    {
      "name": "Epiplex Users",
      "color": "1E5631",
      "label_on_image": true,
      "keywords": [
        "user*",
        "training",
        "how to",
        "unaware",
        "not aware",
        "knowledge",
        "mistake",
        "guidance",
        "clarification",
        "copied",
        "pasted",
        "numeric",
        "caption*",
        "registered",
        "overwrite"
      ],
      "text_box": [
        535,
        185,
        128,
        190
      ]
    },
    {
      "name": "Epiplex Version",
      "color": "B8860B",
      "label_on_image": true,
      "show_versions": true,
      "keywords": [
        "version*",
        "upgrade*",
        "update*",
        "compatib*",
        "release*",
        "bug*",
        "defect*",
        "hotfix*",
        "known issue*",
        "crash*",
        "consolidation",
        "optimi*"
      ],
      "text_box": [
        698,
        222,
        112,
        155
      ]
    },
    {
      "name": "Epiplex Configuration",
      "color": "B8860B",
      "label_on_image": true,
      "keywords": [
        "config*",
        "template*",
        "setting*",
        "buildsettings*",
        "licen*",
        "mapping",
        "parameter*",
        "propert*",
        "elmsssl*",
        "pin",
        "org id",
        "oem",
        "restored",
        "disabled",
        "enabled"
      ],
      "text_box": [
        698,
        400,
        112,
        155
      ]
    },
    {
      "name": "Others",
      "color": "595959",
      "label_on_image": false,
      "keywords": [],
      "text_box": [
        380,
        400,
        125,
        175
      ],
      "label": [
        440,
        596
      ]
    }
  ]
};
