export function createChannelAvatarElement(
    title: string,
    avatarUrl: string,
    wrapClassName = 'avatar-wrap',
    imgClassName = 'avatar-img'
): HTMLDivElement {
    const avatarWrap = document.createElement('div');
    avatarWrap.className = wrapClassName;

    const initial = (title || '?').trim().charAt(0).toUpperCase() || '?';
    const fallbackLetter = document.createElement('span');
    fallbackLetter.textContent = initial;
    avatarWrap.appendChild(fallbackLetter);

    if (avatarUrl) {
        const img = document.createElement('img');
        img.className = imgClassName;
        img.src = avatarUrl;
        img.alt = '';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => {
            img.remove();
        });
        avatarWrap.appendChild(img);
    }

    return avatarWrap;
}
