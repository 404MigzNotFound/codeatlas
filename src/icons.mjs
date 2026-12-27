const paths={
  pulse:'M2 12h5l3-8 4 16 3-8h5',spark:'M10 2l2.5 7 7 2.5-7 2.5-2.5 7-2.5-7-6-2.5 6-2.5zM19 2v5m-2.5-2.5h5',play:'M6 3v18l15-9z',tools:'M4 5h16M4 12h16M4 19h16M8 3v4m8 3v4m-7 3v4',
  city:'M3 21V10h5v11m0-1V3h8v17m0-12h5v13M1 21h22M11 7h2m-2 4h2m-2 4h2',
  links:'M9 5a3 3 0 1 1 6 0 3 3 0 1 1-6 0M2 18a3 3 0 1 1 6 0 3 3 0 1 1-6 0m14 0a3 3 0 1 1 6 0 3 3 0 1 1-6 0M10.5 8l-4 7M13.5 8l4 7M8 18h8',
  history:'M3 11A9 9 0 1 1 5 18M3 4v7h6M12 7v5l3 2',
  layers:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  sidebar:'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1M9 4v16',
  branch:'M6 3v12m0 0a3 3 0 1 0 0 6 3 3 0 1 0 0-6M18 9a3 3 0 1 1 0-6 3 3 0 1 1 0 6M18 9q0 9-9 9',
  collapse:'m7 3 5 5 5-5M7 21l5-5 5 5',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  archive:'M4 8v13h16V8M3 3h18v5H3zM10 12h4',
  help:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2q-2 1.2-2 2.8M12 17h.01',
  x:'m6 6 12 12M6 18 18 6',minus:'M5 12h14',plus:'M5 12h14M12 5v14',down:'m6 9 6 6 6-6',left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',
  share:'M8 13a3 3 0 1 1 0-2m0 2a3 3 0 0 0 0-2M16 5a3 3 0 1 1 6 0 3 3 0 1 1-6 0m0 14a3 3 0 1 1 6 0 3 3 0 1 1-6 0M8 11l8-5M8 13l8 5',
  hand:'M8 11V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6q0 8-7 8-4 0-7-5l-3-5a1.7 1.7 0 0 1 2.6-2L8 13z',
  fit:'M3 9V4h5M16 4h5v5M3 15v5h5m8 0h5v-5',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  orbit:'M19 7a10 6 0 1 1-6.5-1M9 2l4 4-4 4M12 21v-6',
  mouse:'M5 9a7 7 0 1 1 14 0v6a7 7 0 1 1-14 0zM12 7v4',
  folder:'M2 6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2z',
  code:'m8 6-6 6 6 6m8-12 6 6-6 6M14 4l-4 16',
  file:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h6',
  external:'M14 3h7v7M21 3 10 14M10 5H4v15h15v-6',
  github:'M9 21.5C.4 24 1 17 1 17c1.3 0 2.5.9 3 1.7 1.3 2 3.6 1.3 5 .8.1-1 .4-1.7.9-2.1C5.7 17 2 15.4 2 9.8 2 8 2.6 6.6 3.7 5.5c-.4-1.2-.3-2.6.2-3.8 1.1-.2 3 .5 4.6 1.6a15 15 0 0 1 7 0C17 2.2 19 1.5 20 1.7c.5 1.2.6 2.6.2 3.8A6 6 0 0 1 22 9.8c0 5.6-3.7 7.2-7.9 7.6.8.7 1 1.6 1 3.2v2.3H9z'
};
export const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(name==='github'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(name==='github'?'.4':'1.75')+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
for(const el of document.querySelectorAll('[data-i]'))el.outerHTML=icon(el.dataset.i);
