/*
 * Fishbone RCA settings. Edit this file in GitHub to change the defaults for
 * everyone (people can also change keywords in the page; that is saved in
 * their own browser only).
 *
 * Keywords: "word" matches the whole word or phrase,
 *           "word*" matches anything starting with it (install* -> installed).
 * Remarks are checked against every bone; the bone with most keyword hits wins,
 * ties go to the bone listed first. No hit -> "Others".
 *
 * Positions (text_box, title_box ...) are pixels on the 1120 x 633 fishbone
 * image: [x, y, width, height].
 */
window.FISHBONE_CONFIG = {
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
  "filters": {
    "status": [
      "Closed"
    ],
    "service_level": [
      "Level 1 Technical Assistance",
      "Level 2 Trouble Shooting"
    ]
  },
  "column_aliases": {
    "module": [
      "Modules",
      "Module",
      "Component",
      "Product Module"
    ],
    "remarks": [
      "RCA Remarks",
      "RCA",
      "Root Cause",
      "Root Cause Remarks",
      "Resolution Remarks"
    ],
    "status": [
      "Status (Ticket)",
      "Status",
      "Ticket Status"
    ],
    "service_level": [
      "Service Level",
      "Support Level"
    ],
    "version": [
      "Product Version",
      "Epiplex Version",
      "Version"
    ],
    "category": [
      "RCA Category",
      "Root Cause Category"
    ],
    "ticket_id": [
      "Ticket Id",
      "Ticket ID",
      "Ticket No",
      "Ticket Number",
      "Request ID"
    ],
    "created": [
      "Created Time",
      "Created Date",
      "Created On",
      "Created",
      "Open Date"
    ],
    "description": [
      "Ticket Description",
      "Description",
      "Subject"
    ]
  },
  "ignore_remarks": [
    "na",
    "n/a",
    "nan",
    "none",
    "unknown",
    "not specified",
    "-",
    "--",
    "."
  ],
  "max_items_per_bone": 3,
  "max_versions": 5,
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
