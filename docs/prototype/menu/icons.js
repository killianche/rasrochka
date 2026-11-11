const P={
today:'<rect x="3" y="5" width="18" height="16" rx="3.5"/><path d="M3 10h18M8 3v4M16 3v4"/><rect x="13.3" y="13" width="4.4" height="4.4" rx="1.3" fill="currentColor" stroke="none"/>',
contracts:'<path d="M14 2.5H7A2.5 2.5 0 0 0 4.5 5v14A2.5 2.5 0 0 0 7 21.5h10a2.5 2.5 0 0 0 2.5-2.5V8z"/><path d="M14 2.5v4A1.5 1.5 0 0 0 15.5 8h4M8 11.5h5"/><rect x="7.5" y="15" width="2.6" height="2.5" rx="1.25" fill="currentColor" stroke="none"/><rect x="11.2" y="15" width="2.6" height="2.5" rx="1.25" fill="currentColor" stroke="none"/><rect x="14.9" y="15" width="2.6" height="2.5" rx="1.25" fill="currentColor" stroke="none" opacity=".35"/>',
cash:'<path d="M6 7l9.4-3.5a1.5 1.5 0 0 1 1.9.9L18.3 7"/><rect x="3" y="7" width="18" height="13.5" rx="3.5"/><path d="M21 11h-3.75a2.75 2.75 0 0 0 0 5.5H21"/>',
calculator:'<rect x="4.5" y="2.5" width="15" height="19" rx="3.5"/><rect x="7.75" y="5.75" width="8.5" height="3.75" rx="1.2" fill="currentColor" stroke="none"/><path d="M9 13.5h.01M12 13.5h.01M15 13.5h.01M9 17.2h.01M12 17.2h.01M15 17.2h.01" stroke-width="2.4"/>',
clients:'<circle cx="16.5" cy="7.5" r="2.5"/><path d="M16 13a5 5 0 0 1 5 5v1"/><circle cx="9" cy="8" r="3.25"/><path d="M3 20v-.5a6 6 0 0 1 12 0v.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
products:'<path d="M12 2.75 20 7v10l-8 4.25L4 17V7z"/><path d="M4 7l8 4.25L20 7M12 11.25v10"/>',
tariffs:'<path d="M3 12.2V5a2 2 0 0 1 2-2h7.2a2 2 0 0 1 1.4.6l7.3 7.3a2 2 0 0 1 0 2.8l-7.7 7.7a2 2 0 0 1-2.8 0l-6.8-6.8a2 2 0 0 1-.6-1.4z"/><circle cx="7.75" cy="7.75" r="1.5" fill="currentColor" stroke="none"/>',
staff:'<rect x="3.5" y="5.5" width="17" height="15" rx="3"/><rect x="9.5" y="2.5" width="5" height="4.5" rx="1.25"/><circle cx="9" cy="12" r="2"/><path d="M6 17.25a3.3 3.3 0 0 1 6 0M14.5 11.5h3M14.5 15h3"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
coin:'<path d="M4 12h12M12 6l6 6-6 6"/>',
chev:'<path d="M9 6l6 6-6 6"/>',
search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
x:'<path d="M6 6l12 12M18 6 6 18"/>',
};
document.querySelectorAll('[data-i]').forEach(e=>{e.innerHTML=`<svg viewBox="0 0 24 24" class="ico">${P[e.dataset.i]}</svg>`});
