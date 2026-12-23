const shapes = {
    feeds: '<rect x="3.5" y="4" width="7.2" height="7" rx="1.5"/><rect x="13.3" y="4" width="7.2" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7.2" height="6.5" rx="1.5"/><rect x="13.3" y="13.5" width="7.2" height="6.5" rx="1.5"/>',
    channels: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 18.5c0-2.8 2.5-4.8 5.5-4.8s5.5 2 5.5 4.8"/><circle cx="17.2" cy="9.2" r="2.4"/><path d="M15.8 14.3c2.4.3 4.7 1.9 4.7 4.2"/>',
    groupAdd: '<path d="M3 6h11M3 11h11M3 16h7m8-5v9m-4.5-4.5h9"/>',
    groupAssigned: '<path d="M3 6h11M3 11h11M3 16h7m3 0 3 3 5-6"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    folderOpen: '<path d="M3 18V7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v1"/><path d="M3 18l2-7a2 2 0 0 1 2-1h13a1 1 0 0 1 1 1l-2 7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    sidebarGroups: '<path d="M3 7a2 2 0 0 1 2-2h4.2l1.8 2H17a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M7 21h12a2 2 0 0 0 2-2v-7"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    live: '<circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><path d="M8.5 8.5a5 5 0 0 0 0 7m7 0a5 5 0 0 0 0-7M5.7 5.5a9 9 0 0 0 0 13m12.6 0a9 9 0 0 0 0-13"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    minus: '<path d="M5 12h14"/>',
    chevronsDown: '<path d="m6 7 6 6 6-6M6 13l6 6 6-6"/>',
    chevronsUp: '<path d="m6 11 6-6 6 6M6 17l6-6 6 6"/>',
    moreVertical: '<g fill="currentColor" stroke="none"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></g>',
    check: '<path d="m5 12 4 4L19 6"/>',
    tag: '<path d="M5 20V5a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v15l-7-4z"/>',
    filter: '<path d="M3 5h18l-7 8v5l-4 2v-7z"/>',
    pencil: '<path d="m4 16 12-12 4 4L8 20H4zm10-10 4 4"/>'
};

export function iconMarkup(name: keyof typeof shapes): string {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`;
}
