  // ---- panel ------------------------------------------------------------
  const CSS = [
    "#dqc-panel{position:fixed;right:20px;top:64px;width:344px;z-index:2147483000;color:#e6e8ee;font:13px/1.5 \"Inter\",system-ui,sans-serif;border-radius:12px;border:1px solid #2e333d;background:#17191f;overflow:hidden;display:flex;flex-direction:column;max-height:calc(100vh - 84px)}#dqc-panel header{display:flex;align-items:center;gap:10px;padding:12px 14px;background:#1e222a;border-bottom:1px solid #2e333d;cursor:grab;user-select:none;min-width:0;flex-wrap:wrap}#dqc-panel header>div:nth-child(2){min-width:0;flex:1 1 auto}#dqc-panel header:active{cursor:grabbing}#dqc-logo{width:28px;height:28px;border-radius:8px;background:#262b35;border:1px solid #343a46;color:#94a7ff;display:grid;place-items:center;flex:0 0 28px}#dqc-title{font-weight:650;font-size:14px;letter-spacing:0;line-height:1.2;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#dqc-ver{font-size:11px;color:#8e96a6;letter-spacing:0;margin-top:2px}#dqc-actions{flex:1 1 100%;margin-left:0;display:flex;justify-content:flex-end;gap:6px}.dqc-btn{border:1px solid #343a46;border-radius:7px;padding:7px 10px;font:600 11px/1 system-ui,sans-serif;letter-spacing:0;cursor:pointer;background:#22262e;color:#d9dde6;transition:background .12s,border-color .12s}.dqc-btn:hover{background:#2a2f39;border-color:#414858}.dqc-btn:active{background:#1c2027}.dqc-btn:disabled{opacity:.45;cursor:default}#dqc-start{background:#5b74ff;border-color:#5b74ff;color:#fff}#dqc-start:hover{background:#6c83ff;border-color:#6c83ff}#dqc-stop{background:#22262e;color:#d9dde6}#dqc-hide,#dqc-copy,#dqc-diag,#dqc-doctor-open{background:transparent;border-color:transparent;color:#a7aebe;padding:7px 8px}#dqc-hide:hover,#dqc-copy:hover,#dqc-diag:hover,#dqc-doctor-open:hover{background:#262b35;border-color:#343a46;color:#e6e8ee}#dqc-doctor{position:absolute;inset:0;z-index:2;background:#17191f;padding:14px;overflow:auto}#dqc-doctor h2{font-size:14px;margin:0 0 10px}.dqc-doctor-row{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-top:1px solid #2b303a;font-size:11px}.dqc-doctor-row b{text-align:right;color:#d9dde6;font-weight:600}#dqc-doctor-close{margin-top:12px}.dqc-mix{margin-top:9px;padding-top:8px;border-top:1px solid #2b303a}#dqc-chart{padding:12px 14px 10px;background:#191c23;border-bottom:1px solid #2e333d}",
    ".dqc-chart-head{display:flex;justify-content:space-between;align-items:baseline;font-size:11px;color:#8e96a6;margin-bottom:7px}.dqc-chart-head b{color:#d9dde6;font-weight:600}.dqc-chart-bar{display:flex;height:8px;background:#262b35;border-radius:4px;overflow:hidden}.dqc-chart-bar span{display:block;height:100%;width:0}.dqc-chart-bar [data-seg=\"done\"]{background:#3fbf83}.dqc-chart-bar [data-seg=\"ready\"]{background:#e0a54a}.dqc-chart-bar [data-seg=\"running\"]{background:#6b82ff}.dqc-chart-bar [data-seg=\"waiting\"]{background:#4a515f}.dqc-chart-bar [data-mixseg=\"video\"]{background:#3fbf83}.dqc-chart-bar [data-mixseg=\"game\"]{background:#e0a54a}.dqc-chart-bar [data-mixseg=\"other\"]{background:#6b82ff}.dqc-chart-key{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:7px;font-size:11px;color:#8e96a6}",
    ".dqc-chart-key span:before{content:\"\";display:inline-block;width:7px;height:7px;border-radius:2px;margin-right:5px;vertical-align:1px}.dqc-chart-key [data-key=\"done\"]:before{background:#3fbf83}.dqc-chart-key [data-key=\"ready\"]:before{background:#e0a54a}.dqc-chart-key [data-key=\"running\"]:before{background:#6b82ff}.dqc-chart-key [data-key=\"waiting\"]:before{background:#4a515f}.dqc-goal{display:block;width:100%;border:0;background:transparent;color:#8e96a6;font:10px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;text-align:left;padding:3px 0 2px;cursor:pointer}.dqc-goal:hover{color:#d9dde6}#dqc-body{padding:10px 10px 4px;min-height:0;overflow:auto;flex:1 1 auto}.dqc-pick{accent-color:#5b74ff;margin:2px 0 0;cursor:pointer}.dqc-pick:disabled{cursor:not-allowed;opacity:.35}.dqc-card{display:flex;gap:10px;align-items:center;padding:10px;border-radius:8px;background:#1d2027;border:1px solid #2b303a;margin-bottom:8px}",
    ".dqc-card.done{background:#1b2420;border-color:#2c4237}.dqc-card.live{background:#1c2130;border-color:#34406a}.dqc-icon{width:30px;height:30px;flex:0 0 30px;border-radius:7px;display:grid;place-items:center;background:#252a34;color:#98a0b0}.dqc-card.live .dqc-icon{color:#aab6ff;background:#272f45}.dqc-card.done .dqc-icon{color:#66d49c;background:#203029}.dqc-main{flex:1;min-width:0}.dqc-name{font-weight:600;font-size:12px;line-height:1.35;white-space:normal;overflow-wrap:anywhere}.dqc-pill{float:right;margin-left:8px;font-size:9px;font-weight:700;letter-spacing:.3px;padding:3px 6px;border-radius:4px;background:#282d37;color:#a3aab9}.dqc-card.live .dqc-pill{background:#2a3350;color:#c3ccff}",
    ".dqc-card.done .dqc-pill{background:#22352c;color:#7fe4b3}.dqc-track{height:5px;border-radius:3px;background:#2a2f39;margin-top:7px;overflow:hidden}.dqc-fill{height:100%;width:0;background:#5b74ff;transition:width .3s ease}.dqc-card.done .dqc-fill{background:#3fbf83}.dqc-pill[data-id]{cursor:pointer}.dqc-pill[data-id]:hover{background:#343a46}.dqc-btn:focus-visible,.dqc-pill[data-id]:focus-visible,.dqc-claim:focus-visible,#dqc-bubble:focus-visible,#dqc-foot [data-lanes]:focus-visible,#dqc-foot [data-pause-all]:focus-visible,.dqc-pick:focus-visible,.dqc-goal:focus-visible{outline:2px solid #8fa2ff;outline-offset:2px}.dqc-pause{background:#333944!important;color:#c9d0dd!important}#dqc-foot [data-lanes],#dqc-foot [data-pause-all]{cursor:pointer;color:#98a1b0}",
    ".dqc-month{margin-top:9px;padding-top:8px;border-top:1px solid #2b303a}.dqc-month .dqc-chart-head{margin-bottom:5px}.dqc-month-bars{display:flex;align-items:flex-end;gap:8px;height:48px}.dqc-month-col{display:flex;flex:1;min-width:0;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px}.dqc-month-col b{font:600 10px/1 ui-monospace,SFMono-Regular,Consolas,monospace;color:#d9dde6}.dqc-month-col i{display:block;width:100%;max-width:42px;background:#5b74ff;border-radius:2px}.dqc-month-col span{font:10px/1 ui-monospace,SFMono-Regular,Consolas,monospace;color:#8e96a6}",
    "#dqc-foot [data-lanes]:hover,#dqc-foot [data-pause-all]:hover{color:#c3ccff}.dqc-week{display:flex;align-items:center;gap:8px;margin-top:7px;font-size:11px;color:#8e96a6}.dqc-week-bars{display:flex;align-items:flex-end;gap:3px;height:16px}.dqc-week-bars i{display:block;width:7px;background:#5b74ff;border-radius:2px}.dqc-claim{cursor:pointer;background:#3a3020!important;color:#f0c27a!important}.dqc-claim:hover{background:#4a3c27!important}.dqc-queue{padding:9px 14px;border-bottom:1px solid #2e333d;background:#171a20;font-size:11px;color:#8e96a6}.dqc-queue-head{display:flex;justify-content:space-between;margin-bottom:6px}.dqc-queue-head b{color:#d9dde6;font-weight:600}.dqc-queue-row{display:flex;gap:8px;overflow:hidden}.dqc-queue-item{min-width:0;flex:1;padding:6px 7px;border:1px solid #2b303a;border-radius:6px;background:#1d2027}.dqc-queue-item strong{display:block;color:#d9dde6;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dqc-queue-item em{display:block;color:#98a0b0;font-style:normal;margin-top:2px}.dqc-queue-item[data-state=RUNNING] em{color:#aab6ff}.dqc-queue-item[data-state=CLAIM] em{color:#f0c27a}.dqc-queue-item[data-state=DONE] em{color:#7fe4b3}.dqc-meta{font-size:11px;color:#8e96a6;margin-top:5px;letter-spacing:0}#dqc-log{margin:8px 10px 0;padding:9px 10px;max-height:124px;flex:0 0 auto;overflow:auto;border-radius:7px;background:#111319;border:1px solid #262b35;font:11px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;color:#98a0b0;white-space:pre-wrap}#dqc-log .ok{color:#7fe4b3}#dqc-log .err{color:#ff9aa4}#dqc-log .time{color:#737c8d}#dqc-bubble{position:fixed;right:20px;bottom:20px;z-index:2147483000;width:44px;height:44px;border:1px solid #343a46;border-radius:8px;background:#1e222a;color:#d9dde6;font:700 12px/1 system-ui,sans-serif;cursor:pointer;letter-spacing:.3px}",
    "#dqc-bubble:hover{background:#2a2f39}#dqc-foot{padding:10px 14px 12px;font-size:10px;color:#8e96a6;letter-spacing:0;display:flex;flex-wrap:wrap;gap:4px 10px;justify-content:space-between}#dqc-foot b{color:#a7aebe;font-weight:600}.dqc-made{color:#737c8d;letter-spacing:.02em}.dqc-due{margin-top:9px;padding-top:8px;border-top:1px solid #2b303a}.dqc-due-rows{display:grid;gap:4px;margin-top:6px}.dqc-due-row{display:grid;grid-template-columns:104px 1fr 54px;gap:6px;align-items:center;font-size:10px;color:#8e96a6}.dqc-due-row span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dqc-due-track{height:5px;background:#2a2f39;border-radius:2px;overflow:hidden}.dqc-due-work{display:block;height:100%;background:#5b74ff;border-radius:2px}.dqc-due-row[data-plan=fits] .dqc-due-work{background:#3fbf83}.dqc-due-row[data-plan=late] .dqc-due-work{background:#e0a54a}.dqc-due-row[data-plan=manual] .dqc-due-work{background:#4a515f}.dqc-due-num{text-align:right;line-height:1.15}.dqc-due-num b{display:block;color:#d9dde6;font:600 10px ui-monospace,SFMono-Regular,Consolas,monospace}.dqc-due-num em{display:block;color:#8e96a6;font:9px ui-monospace,SFMono-Regular,Consolas,monospace;font-style:normal}.dqc-due-row[data-plan=late] .dqc-due-num em{color:#f0c27a}@media (prefers-reduced-motion:reduce){.dqc-btn,.dqc-fill{transition:none}}@media (max-width:359px){.dqc-pill{float:none;display:block;width:max-content;margin:0 0 4px}.dqc-name{font-size:11.5px}}"
  ].join('');
  // Round 54 flat ledger skin. The base CSS keeps the layout; this layer owns the look.
  const THEME = "#dqc-panel{--ink:#e9e7dc;--mut:#a6aa98;--dim:#8a8f7c;--line:#343a2c;--bg:#141610;--raise:#1a1d16;--acc:#c9e88b;color:var(--ink);font:13px/1.5 ui-sans-serif,system-ui,sans-serif;font-variant-numeric:tabular-nums;background:var(--bg);border:1px solid var(--line);border-radius:6px;right:16px;top:64px;width:min(360px,calc(100vw - 32px))}#dqc-panel header{padding:11px 14px 9px;background:var(--raise);border-bottom:1px solid var(--line);gap:8px}#dqc-logo{width:24px;height:24px;border-radius:3px;background:transparent;border:1px solid var(--line);color:var(--acc);flex:0 0 24px}#dqc-title{font-family:Georgia,'Times New Roman',serif;font-size:16px;font-weight:600;letter-spacing:-.2px}#dqc-ver{font:9px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.8px;text-transform:lowercase;color:var(--dim)}#dqc-actions{gap:4px;flex-wrap:wrap}.dqc-btn{border-radius:3px;padding:8px 9px;font:600 10px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.4px;text-transform:lowercase;background:transparent;border:1px solid var(--line);color:var(--ink);min-height:32px}.dqc-btn:hover{background:#252a1f;border-color:#4a5240}#dqc-start{background:var(--acc);border-color:var(--acc);color:#141610}#dqc-start:hover{background:#d7f0a4;border-color:#d7f0a4}#dqc-stop{background:transparent}#dqc-hide,#dqc-copy,#dqc-diag,#dqc-doctor-open{border-color:transparent;color:var(--mut);text-transform:none;letter-spacing:0}#dqc-hide:hover,#dqc-copy:hover,#dqc-diag:hover,#dqc-doctor-open:hover{background:#252a1f;border-color:var(--line);color:var(--ink)}#dqc-ver{display:inline-block;font:9px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.8px;text-transform:lowercase;color:var(--dim);text-decoration:none}#dqc-upd{display:inline-block;margin-left:6px;color:var(--acc);font:700 8px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.8px;text-transform:lowercase;text-decoration:underline;text-underline-offset:2px}#dqc-upd[hidden]{display:none}#dqc-upd-note{flex:1 1 100%;margin-top:2px;font:10px/1.35 ui-sans-serif,system-ui,sans-serif;letter-spacing:0;text-transform:none;color:var(--mut)}#dqc-upd-note[hidden]{display:none}#dqc-deadline{display:inline-block;margin-left:6px;font:700 8px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.6px;text-transform:lowercase;color:var(--mut)}#dqc-deadline[data-soon=\"1\"]{color:#e0a54a}#dqc-deadline[hidden]{display:none}" +
    "#dqc-chart{padding:12px 14px 12px;background:var(--bg);border-bottom:1px solid var(--line)}#dqc-focus{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:start;padding:0 0 11px;border-bottom:1px solid var(--line);margin-bottom:10px}.dqc-focus-kicker{grid-column:1/-1;font:700 9px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:1.2px;text-transform:lowercase;color:var(--acc)}.dqc-focus-name{font:600 13px/1.35 ui-sans-serif,system-ui,sans-serif;color:var(--ink);min-width:0;overflow-wrap:anywhere}.dqc-focus-meta{grid-column:1;font:10px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut);overflow-wrap:anywhere}.dqc-focus-go{grid-column:2;grid-row:2 / span 2;align-self:center;white-space:nowrap}#dqc-focus[data-state=clear] .dqc-focus-name{color:var(--mut)}.dqc-chart-head{font:700 9px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:1px;text-transform:lowercase;color:var(--dim);margin-bottom:8px;align-items:center}.dqc-chart-head b{color:var(--ink);font:600 10px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:0;text-transform:none}#dqc-doctor-open{font:600 9px/1 ui-sans-serif,system-ui,sans-serif;padding:5px 7px;border:1px solid var(--line);border-radius:3px;min-height:0}.dqc-chart-bar{height:6px;border-radius:0;background:#2a2f22;gap:1px}.dqc-chart-key{font:9px/1.3 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim);letter-spacing:.2px;text-transform:lowercase}#dqc-chart > .dqc-chart-key{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}#dqc-chart > .dqc-chart-key span{display:block;border-top:1px solid var(--line);padding-top:5px}#dqc-chart > .dqc-chart-key span:before{display:none}#dqc-chart > .dqc-chart-key b{display:block;font:600 15px/1.1 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ink);letter-spacing:-.3px;margin-bottom:2px}#dqc-chart>.dqc-chart-key .dqc-filter b{font-size:22px}.dqc-filter{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:44px;min-width:0;padding:6px 7px;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--dim);font:inherit;text-align:left;cursor:pointer}.dqc-filter[aria-pressed=\"true\"]{background:var(--acc);border-color:var(--acc);color:#141610}.dqc-filter:focus-visible,.dqc-filter-reset:focus-visible{outline:2px solid #5b74ff;outline-offset:2px}.dqc-filter-state{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:5px;font:10px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim)}.dqc-sort,.dqc-ready-orbs,.dqc-filter-reset{min-height:24px;padding:2px 4px;border:1px solid var(--line);border-radius:4px;background:transparent;color:var(--dim);font:inherit;cursor:pointer}.dqc-sort[aria-pressed=\"true\"]{color:var(--ink);border-color:var(--dim)}.dqc-filter-reset{min-height:24px;padding:2px 6px;border:1px solid var(--line);border-radius:4px;background:transparent;color:var(--dim);font:inherit;cursor:pointer}.dqc-filter-reset[aria-pressed=\"true\"]{color:var(--ink);border-color:var(--dim)}@media(max-width:380px){#dqc-chart>.dqc-chart-key{grid-template-columns:repeat(2,minmax(0,1fr))}}.dqc-week{font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}.dqc-week-bars i{background:var(--acc)}.dqc-mix{margin-top:10px;padding-top:9px;border-top:1px solid var(--line)}.dqc-mix .dqc-chart-key{display:flex;gap:4px 12px;margin-top:7px}.dqc-goal{border-top:1px solid var(--line);margin-top:8px;padding-top:6px;color:var(--mut);font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace}.dqc-due{margin-top:10px;padding-top:9px;border-top:1px solid var(--line)}.dqc-due-row{grid-template-columns:64px 1fr 46px;gap:6px;font:9.5px/1.3 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}.dqc-due-track{height:3px;border-radius:0;background:#2a2f22}.dqc-due-work{border-radius:0;background:var(--acc)}.dqc-due-num b{font-size:10px}.dqc-month{margin-top:10px;padding-top:9px;border-top:1px solid var(--line)}.dqc-month-col b,.dqc-month-col span{color:var(--mut)}.dqc-month-col i{background:var(--acc);border-radius:0}" +
    "#dqc-body{padding:0 12px 2px}.dqc-card{border:0;border-bottom:1px solid var(--line);border-left:2px solid transparent;border-radius:0;background:transparent;padding:11px 2px 11px 10px;margin:0;gap:10px}.dqc-card.live{border-left-color:var(--acc);background:#191c14}.dqc-card.done{border-left-color:#6ea97a;background:transparent}.dqc-focus-hit{border-left-color:var(--acc)!important;background:#20251a!important}.dqc-icon{width:26px;height:26px;flex:0 0 26px;border-radius:0;background:transparent;border:1px solid var(--line);color:var(--mut)}.dqc-card.live .dqc-icon{background:transparent;color:var(--acc);border-color:var(--acc)}.dqc-card.done .dqc-icon{background:transparent;color:#8fd3a0;border-color:#3f5a45}.dqc-name{font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif}.dqc-pill{float:right;border-radius:2px;border:1px solid var(--line);background:transparent;color:var(--mut);font:700 8.5px/1 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.7px;padding:3px 5px}.dqc-card.live .dqc-pill{background:transparent;color:var(--ink);border-color:var(--acc)}.dqc-card.done .dqc-pill{background:transparent;color:#8fd3a0;border-color:#3f5a45}.dqc-claim{background:transparent!important;color:#e3b567!important;border-color:#6d5930!important}.dqc-pause{background:transparent!important;color:var(--ink)!important;border-color:#5a5f50!important}.dqc-track{height:3px;border-radius:0;background:#2a2f22;margin-top:6px}.dqc-fill{border-radius:0;background:var(--acc);transition:width .3s ease}.dqc-card.done .dqc-fill{background:#6ea97a}.dqc-meta{font:9.5px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut);letter-spacing:0}.dqc-queue{padding:10px 14px;background:transparent;border-bottom:1px solid var(--line);font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}.dqc-queue-head b{color:var(--ink);font-weight:600}.dqc-queue-item{border-radius:0;background:transparent;border:1px solid var(--line);padding:6px}.dqc-queue-item strong{font:600 10px/1.35 ui-sans-serif,system-ui,sans-serif;color:var(--ink)}.dqc-queue-item em{font:9px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}#dqc-log{border-radius:0;background:#0f110c;border:1px solid var(--line);font:10px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}#dqc-foot{font:9px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim)}#dqc-foot b{color:var(--mut)}.dqc-made{color:var(--dim)}.dqc-empty{padding:18px 6px;text-align:left}.dqc-empty b{display:block;font:600 12px/1.3 ui-sans-serif,system-ui,sans-serif;color:var(--ink)}.dqc-empty span{display:block;margin-top:4px;font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}#dqc-bubble{border-radius:3px;border-color:var(--line);background:var(--raise);color:var(--ink);font:700 11px/1 ui-monospace,SFMono-Regular,Consolas,monospace}#dqc-bubble:hover{background:#252a1f}#dqc-doctor{background:var(--bg);padding:14px}#dqc-doctor h2{font:600 15px/1.3 Georgia,'Times New Roman',serif;color:var(--ink)}.dqc-doctor-row{border-top:1px solid var(--line);font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}.dqc-doctor-row b{color:var(--ink)}#dqc-doctor-close{margin-top:12px}#dqc-stats{border-top:1px solid var(--line);margin-top:8px;padding-top:2px}#dqc-stats summary{cursor:pointer;min-height:32px;display:flex;align-items:center;gap:8px;font:700 9px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:1px;text-transform:lowercase;color:var(--mut);list-style:none}#dqc-stats summary::-webkit-details-marker{display:none}#dqc-stats summary:before{content:'+';color:var(--acc);font-size:14px;line-height:1}#dqc-stats[open] summary:before{content:'−'}#dqc-log{max-height:96px}#dqc-panel :focus-visible{outline:2px solid var(--acc);outline-offset:2px}#dqc-panel[data-theme=light]{--ink:#1f2219;--mut:#52574a;--dim:#6a7060;--line:#cdd2c1;--bg:#f7f6ef;--raise:#fcfbf5;--acc:#4b6b12}#dqc-panel[data-theme=light] .dqc-card.live{background:#eef1e4}#dqc-panel[data-theme=light] .dqc-focus-hit{background:#e9eedc!important}#dqc-panel[data-theme=light] .dqc-track,#dqc-panel[data-theme=light] .dqc-due-track{background:#dfe3d4}#dqc-panel[data-theme=light] #dqc-log{background:#eeeee6}#dqc-panel[data-theme=light] .dqc-btn:hover,#dqc-panel[data-theme=light] #dqc-bubble:hover{background:#e8ecdd}#dqc-panel[data-theme=light] #dqc-start{color:#f7f6ef}#dqc-panel[data-theme=light] .dqc-claim{color:#7a5410!important;border-color:#c9a86a!important}#dqc-panel[data-theme=light] .dqc-card.done .dqc-fill{background:#3f7a4e}#dqc-bubble[data-theme=light]{--line:#cdd2c1;--raise:#fcfbf5;--ink:#1f2219}#dqc-panel,#dqc-bubble{transition:opacity 160ms ease-out}#dqc-card,.dqc-pill{transition:opacity 160ms ease-out,transform 160ms ease-out}@media(prefers-reduced-motion:reduce){#dqc-panel,#dqc-bubble,#dqc-card,.dqc-pill{transition:none}}@media(max-width:359px){.dqc-pill{float:none;display:block;width:max-content;margin:0 0 4px}.dqc-name{font-size:11.5px}.dqc-due-row{grid-template-columns:54px 1fr 42px}#dqc-theme{display:none}}";
  const ICON = {
    bolt: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4.5 13.5H11l-1 8.5 9-12h-6l1-8z"/></svg>',
    video: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M4 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm15.5 3.4 3.1-2a.7.7 0 0 1 1.1.6v10a.7.7 0 0 1-1.1.6l-3.1-2z"/></svg>',
    game: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M7 8h10a5 5 0 0 1 0 10H7A5 5 0 0 1 7 8zm1 3v1.5H6.5V14H8v1.5h1.5V14H11v-1.5H9.5V11zm6.5.8a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm2 2.2a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg>',
    clock: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 5v5.6l4 2.3-1 1.7-5-2.9V7z"/></svg>'
  };
  function esc(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function log(text, kind) {
    state.lines.push({ text, kind: kind || '' });
    if (state.lines.length > 140) state.lines.shift();
    const box = state.ui && state.ui.querySelector('[data-log]');
    if (!box) return;
    const row = document.createElement('div');
    row.className = kind || '';
    const time = document.createElement('span');
    time.className = 'time';
    time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '  ';
    row.appendChild(time);
    row.appendChild(document.createTextNode(text));
    box.appendChild(row);
    while (box.childElementCount > 140) box.removeChild(box.firstChild);
    box.scrollTop = box.scrollHeight;
  }
  // A per-account journal keeps done/skipped/failed and the latest 200; copying it is what makes the panel useful when something fails.
  function journalRows() {
    return Array.from(state.journal.entries())
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, SAVED_LIMIT);
  }
  function journalText() {
    const rows = journalRows().map(([id, entry]) => new Date(entry.at).toISOString() + ' ' + entry.state + ' ' + id);
    // The queue line answers "was there work left?" in a pasted report.
    const queue = totalLeftSeconds() ? totalEtaText() + finishClockText() : '';
    const cool = (coolDownLeft() ? ' · cooldown ' + coolDownLabel(coolDownLeft()) + ' · ends ' + coolDownClock(Date.now() + coolDownLeft()) + (coolDownStrike() ? ' · strike ' + coolDownStrike() : '') : '') + ' · lanes video ' + (state.video ? 1 : 0) + '/1 · game ' + activeGames.size + '/' + gameLimit();
    return ['quest journal: ' + rows.length + ' entries · ' + paused.size + ' paused · ' + dailyCapText(state.quests, Date.now(), journalDoneRows()) + cool + (queue ? ' ' + queue : '') + ' · v' + VERSION].concat(rows).join('\n');
  }
  async function copyJournal() {
    const text = journalText();
    const rows = journalRows().length;
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        // writeText returns a promise: without await it logged "copied"
        // even when the clipboard refused.
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch (err) { copied = false; }
    log(copied
      ? 'Journal copied to the clipboard: ' + rows + ' entries'
      : 'Clipboard unavailable; the journal has ' + rows + ' entries');
  }
  // Dark first: an install with no saved choice stays dark, and the switch writes only when the user picks a theme.
  function panelTheme(pick) { let theme = pick; if (theme) { try { localStorage.setItem('dqc-theme', theme); } catch (err) { /* private mode */ } } else { try { theme = localStorage.getItem('dqc-theme') === 'light' ? 'light' : 'dark'; } catch (err) { theme = 'dark'; } } const panel = state.ui; if (panel) panel.setAttribute('data-theme', theme); const chip = document.getElementById('dqc-bubble'); if (chip) chip.setAttribute('data-theme', theme); const button = panel && panel.querySelector('#dqc-theme'); if (button) { button.textContent = theme === 'dark' ? 'light' : 'dark'; button.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false'); button.title = theme === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme'; } return theme; }
  function mount() {
    if (state.ui) return state.ui; state.focusSig = '';
    const style = document.createElement('style'); style.id = 'dqc-style';
    style.textContent = CSS + THEME;
    document.head.appendChild(style);
    const panel = document.createElement('section');
    panel.id = 'dqc-panel'; panel.setAttribute('aria-label', NAME);
    panel.innerHTML = [
      '<header data-drag><div id="dqc-logo">' + ICON.bolt + '</div>',
      '<div><h1 id="dqc-title">' + NAME + '</h1><div><a id="dqc-ver" href="https://github.com/ezurinho/discord-quest-completer/releases/latest" target="_blank" rel="noopener noreferrer" title="Open the latest release">v' + VERSION + '</a><a id="dqc-upd" href="https://github.com/ezurinho/discord-quest-completer/releases/latest" target="_blank" rel="noopener noreferrer" hidden>update</a><span id="dqc-deadline" data-deadline hidden></span></div></div>' + '<div id="dqc-upd-note" hidden></div>',
      '<div id="dqc-actions">',
      '<button class="dqc-btn" id="dqc-start">Start</button>',
      '<button class="dqc-btn" id="dqc-stop" disabled>Stop</button>',
      '<button class="dqc-btn" id="dqc-copy" title="Copy the quest journal to the clipboard">Copy</button>',
      '<button class="dqc-btn" id="dqc-diag" title="Show what the client sees in the log" aria-label="Show client details in the log">Info</button>',
      '<button class="dqc-btn" id="dqc-theme" aria-pressed="false" title="Switch to the light theme">light</button>','<button class="dqc-btn" id="dqc-hide" title="Hide the panel" aria-label="Hide the panel">Hide</button>',
      '</div></header>',
      '<div id="dqc-chart" data-chart aria-label="Quest status summary"><section id="dqc-focus" data-focus data-state="clear" aria-labelledby="dqc-focus-kicker"><div class="dqc-focus-kicker" id="dqc-focus-kicker">Next up</div><div class="dqc-focus-name" data-focus-name>No quest selected</div><div class="dqc-focus-meta" data-focus-meta>Open the Quests page once, then press Info.</div><button type="button" class="dqc-btn dqc-focus-go" data-focus-go hidden>Focus</button></section><div class="dqc-chart-head"><span>Quest status</span><button class="dqc-btn" id="dqc-doctor-open" title="Check this setup without an account">Check my setup</button><b data-chart-total>0 / 0</b></div><div class="dqc-meta" data-daily title="Discord limits accounts aged 13 to 17 to three quests per day">Daily 0 completed · teen cap 3</div><div class="dqc-chart-bar" data-chart-bar role="img" aria-label="No quests"><span data-seg="done"></span><span data-seg="ready"></span><span data-seg="running"></span><span data-seg="waiting"></span></div><div class="dqc-chart-key" role="group" aria-label="Filter quests by state"><button type="button" class="dqc-filter" data-filter="done" data-key="done" aria-pressed="false"><b>0</b>Claimed</button><button type="button" class="dqc-filter" data-filter="ready" data-key="ready" aria-pressed="false"><b>0</b>Ready</button><button type="button" class="dqc-filter" data-filter="running" data-key="running" aria-pressed="false"><b>0</b>Running</button><button type="button" class="dqc-filter" data-filter="waiting" data-key="waiting" aria-pressed="false"><b>0</b>Waiting</button></div><div class="dqc-filter-state"><span data-filter-state aria-live="polite">Showing all 0</span><button type="button" class="dqc-sort" data-sort title="Order the list by Orbs per minute">By progress</button><button type="button" class="dqc-ready-orbs" data-ready-orbs title="Show quests with Orbs ready to claim" aria-label="No Orbs ready to claim">0 Orbs ready</button><button type="button" class="dqc-filter-reset" data-filter="all" aria-pressed="true">All</button></div><details id="dqc-stats"><summary>More stats</summary><div class="dqc-week"><span class="dqc-week-bars" data-week-bars role="img" aria-label="Last 7 days: no completed quests"></span><span data-week>Last 7 days: 0 completed · best 0 in a day · streak 0 days · avg 0/day</span></div><div class="dqc-mix"><div class="dqc-chart-head"><span>Quest mix by type</span><b data-mix-total>0 quests</b></div><div class="dqc-chart-bar" data-mix-bar role="img" aria-label="No quests"><span data-mixseg="video"></span><span data-mixseg="game"></span><span data-mixseg="other"></span></div><div class="dqc-chart-key"><span data-mixkey="video">Video 0</span><span data-mixkey="game">Game 0</span><span data-mixkey="other">Other 0</span></div></div><div data-orbs style="margin-top:8px"><div class="dqc-chart-bar" data-orb-bar role="img" aria-label="No Orbs" style="height:6px"><span data-seg="done" data-orbseg="claimed"></span><span data-seg="ready" data-orbseg="ready"></span><span data-seg="running" data-orbseg="running"></span><span data-seg="waiting" data-orbseg="waiting"></span></div><div class="dqc-meta" data-orb-keyline style="margin-top:4px;font-size:11px">Orbs 0</div><button type="button" class="dqc-goal" data-orb-goal title="Click to change the Orb goal">Orb goal 1000 · 0 / 1000</button></div><div class="dqc-due" data-expiry aria-label="Deadline runway"><div class="dqc-chart-head"><span>Deadline runway</span><b data-expiry-count>none</b></div><div class="dqc-due-rows" data-expiry-rows></div></div><div class="dqc-month"><div class="dqc-chart-head"><span>Quests per week</span><b data-month-total>0 in 4 weeks</b></div><div class="dqc-month-bars" data-month-bars role="img" aria-label="Last 4 weeks: no completed quests"></div></div></details></div>',
      '<div id="dqc-queue" data-queue aria-label="Quest queue"><div class="dqc-queue-head"><span>Quest queue</span><b data-queue-count>0 active</b></div><div class="dqc-queue-row" data-queue-row></div><div class="dqc-meta" data-retry-note></div></div>',
      '<div id="dqc-doctor" hidden role="dialog" aria-modal="true" aria-labelledby="dqc-doctor-title"><h2 id="dqc-doctor-title">Check my setup</h2><div data-doctor></div><button class="dqc-btn" id="dqc-doctor-close">Close</button></div>',
      '<div id="dqc-body"><div data-list aria-label="Quests"></div></div>',
      '<div id="dqc-log" data-log role="log" aria-live="polite" aria-label="Activity log" tabindex="0"></div>',
      '<div id="dqc-foot"><span data-count>—</span><span data-lanes role="button" tabindex="0" aria-label="Change the game lane limit" title="Click to change the game lane limit"></span><span data-pause-all role="button" tabindex="0" aria-label="Pause or resume every quest" title="Pause or resume every quest">pause all</span><span class="dqc-made">made by ezur</span><span><b>Ctrl+Shift+I</b> to reopen</span></div>'
    ].join('');
    document.body.appendChild(panel);
    state.ui = panel; panelTheme();
    panel.querySelector('#dqc-start').addEventListener('click', () => run());
    panel.querySelector('#dqc-stop').addEventListener('click', () => stop());
    panel.querySelector('#dqc-copy').addEventListener('click', () => copyJournal());
    panel.querySelector('#dqc-doctor-open').addEventListener('click', () => openDoctor()); panel.querySelector('[data-orb-goal]').addEventListener('click', () => setOrbGoal()); panel.querySelector('[data-focus-go]').addEventListener('click', () => { const go = panel.querySelector('[data-focus-go]'), id = go.getAttribute('data-quest'); if (id) focusCard(id); }); for (const button of panel.querySelectorAll('[data-filter]')) button.addEventListener('click', () => setQuestFilter(button.dataset.filter)); panel.querySelector('[data-ready-orbs]').addEventListener('click', () => setQuestFilter('ready')); panel.querySelector('[data-sort]').addEventListener('click', () => setSort());
    panel.querySelector('#dqc-doctor-close').addEventListener('click', () => closeDoctor(true)); panel.querySelector('#dqc-doctor').addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.preventDefault(); closeDoctor(true); } if (event.key === 'Tab') { event.preventDefault(); panel.querySelector('#dqc-doctor-close').focus(); } });
    panel.querySelector('#dqc-diag').addEventListener('click', () => diagnose());
    panel.querySelector('#dqc-hide').addEventListener('click', () => hide()); panel.querySelector('#dqc-theme').addEventListener('click', () => panelTheme(panelTheme() === 'dark' ? 'light' : 'dark'));
    const pauseAll = panel.querySelector('[data-pause-all]'); if (pauseAll) { pauseAll.addEventListener('click', pauseAllToggle); pauseAll.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pauseAllToggle(); } }); }
    try {
      const saved = JSON.parse(localStorage.getItem('dqc-pos') || 'null');
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        const pos = clampPanelPos(saved.left, saved.top, window.innerWidth, window.innerHeight, panel.offsetWidth || 344, panel.offsetHeight || 180);
        panel.style.left = pos.left + 'px'; panel.style.top = pos.top + 'px'; panel.style.right = 'auto';
      }
    } catch (err) { try { localStorage.removeItem('dqc-pos'); } catch (e) { /* private mode */ } }
    panel.querySelector('[data-list]').addEventListener('click', (event) => {
      const closest = event.target && event.target.closest ? event.target.closest.bind(event.target) : null;
      const claimHit = closest && closest('.dqc-claim');
      if (claimHit) {
        const quest = state.quests.find((q) => q.id === claimHit.dataset.id);
        if (quest) claim(quest, true);
        return;
      }
      const pill = closest && closest('.dqc-pill[data-id]');
      if (pill) togglePause(pill.dataset.id);
    });
    const laneBox = panel.querySelector('[data-lanes]');
    if (laneBox) {
      const nextLimit = () => setGameLimit(gameLimit() % 3 + 1);
      laneBox.addEventListener('click', nextLimit);
      laneBox.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); nextLimit(); } });
    }
    panel.querySelector('[data-list]').addEventListener('keydown', (event) => {
      const target = (event.key === 'Enter' || event.key === ' ') && event.target.closest ? event.target.closest('.dqc-pill[data-id], .dqc-claim[data-id]') : null; if (target) { event.preventDefault(); target.click(); }
    });
    panel.querySelector('[data-list]').addEventListener('change', (event) => {
      const box = event.target;
      if (!box || !box.classList || !box.classList.contains('dqc-pick')) return;
      syncAccount();
      if (box.checked) { state.selected.add(box.dataset.id); state.optedOut.delete(box.dataset.id); }
      else { state.selected.delete(box.dataset.id); state.optedOut.add(box.dataset.id); }
      saveIds(accountKey('dqc-opted-out'), state.optedOut);
      if (box.checked && state.mods) { const quest = state.quests.find((q) => q.id === box.dataset.id); if (quest) beatIfDriven(state.mods, quest); }
    });
    // The quests can be configured before Start: render this account's list now.
    try {
      const mods = modules();
      if (mods.questStore) { state.mods = mods; state.quests = allQuests(mods); syncAccount(); render(); chooseDefaults(); }
    } catch (err) { state.loadError = true; render(); }
    drag(panel, panel.querySelector('[data-drag]'));
    // Any path but this one closes the panel and takes the hooks with it.
    route.path = window.location.pathname;
    for (const name of ['pushState', 'replaceState']) { const real = name === 'pushState' ? route.push : route.replace; window.history[name] = function () { const out = real.apply(this, arguments); onRoute(); return out; }; }
    window.addEventListener('popstate', onRoute);
    return panel;
  }
  // Hiding used to leave a re-paste as the only way back. A small chip in the corner brings the same panel back, so there is still exactly one copy running.
  function bubble() {
    if (document.getElementById('dqc-bubble')) return;
    const chip = document.createElement('button');
    chip.id = 'dqc-bubble';
    chip.textContent = 'QC';
    chip.title = 'Quest Completer';
    chip.addEventListener('click', () => {
      chip.remove();
      const panel = mount();
      panel.style.display = '';
    });
    document.body.appendChild(chip);
  }
  function hide() {
    const panel = state.ui;
    if (!panel) return;
    panel.style.display = 'none';
    bubble();
  }
  // The panel belongs to the channel where it was opened. Discord changes the channel through the history API, not a page load, so a path change closes the panel: timers stop, the style and chip go, and the hooks come off.
  const route = { path: window.location.pathname, push: window.history.pushState, replace: window.history.replaceState };
  function closePanel() {
    if (!state.ui && !state.running) return;
    stop();
    window.history.pushState = route.push; window.history.replaceState = route.replace; window.removeEventListener('popstate', onRoute);
    for (const id of ['dqc-panel', 'dqc-style', 'dqc-bubble']) { const node = document.getElementById(id); if (node) node.remove(); }
    state.ui = null; state.sig = '';
  }
  function onRoute() { if (state.ui && window.location.pathname !== route.path) closePanel(); }
  function drag(panel, handle) {
    let ox = 0, oy = 0, moving = false, frame = 0, nx = 0, ny = 0;
    handle.addEventListener('pointerdown', (event) => {
      if (event.target.closest('button')) return;
      moving = true;
      ox = event.clientX - panel.offsetLeft;
      oy = event.clientY - panel.offsetTop;
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', (event) => {
      if (!moving) return;
      const pos = clampPanelPos(event.clientX - ox, event.clientY - oy, window.innerWidth, window.innerHeight, panel.offsetWidth || 344, panel.offsetHeight || 180);
      nx = pos.left; ny = pos.top;
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; panel.style.left = nx + 'px'; panel.style.top = ny + 'px'; panel.style.right = 'auto'; });
    });
    handle.addEventListener('pointerup', () => {
      moving = false; if (frame) { cancelAnimationFrame(frame); frame = 0; }
      panel.style.left = nx + 'px'; panel.style.top = ny + 'px'; panel.style.right = 'auto';
      try { localStorage.setItem('dqc-pos', JSON.stringify({ left: panel.offsetLeft, top: panel.offsetTop })); } catch (err) { /* private mode */ }
    });
  }