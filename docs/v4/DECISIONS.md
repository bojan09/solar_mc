# V4 decisions
- Path chosen by the Owner: **browser-only with honest labels**. No server is added. Features that need one (server-side enforcement, multi-device sync, external API with secrets) are shown as BLOCKED / INTEGRATION REQUIRED on `#/readiness`; nothing is presented as live.
- Autonomy: all phases, one final report.
- Every V4 feature extends an existing V2/V3 module and runs through `dispatch`.
