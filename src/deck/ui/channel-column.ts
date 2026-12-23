import { DEFAULT_LOCALE, getDeckMessages, type SupportedLocale } from '../../shared/i18n';
import type { DeckColumnConfig, DeckVideoItem } from '../../shared/types';
import { createChannelAvatarElement } from './avatar';
import { createNewContentDot } from './new-content-dot';

const SKELETON_COUNT = 5;

export type ColumnViewState =
    | { status: 'loading' }
    | {
          status: 'ready';
          videos: readonly DeckVideoItem[];
          hasMore: boolean;
          isLoadingMore?: boolean;
      }
    | { status: 'empty' }
    | { status: 'error'; message: string };

export interface ChannelColumnOptions {
    column: DeckColumnConfig;
    locale?: SupportedLocale;
    index: number;
    totalCount: number;
    onMoveStep: (columnId: string, direction: -1 | 1) => void;
    onRefresh: (columnId: string) => void;
    onRemove: (columnId: string) => void;
    onLoadMore: (columnId: string) => void;
    onRetry: (columnId: string) => void;
}

export interface ChannelColumnComponent {
    readonly columnId: string;
    readonly element: HTMLElement;
    setPosition: (index: number, totalCount: number) => void;
    setState: (state: ColumnViewState) => void;
    setHasNewContent: (hasNewContent: boolean) => void;
    flashHighlight: () => void;
    destroy: () => void;
}

function createSkeletonCard(): HTMLDivElement {
    const card = document.createElement('div');
    card.className = 'skeleton-card';
    card.setAttribute('aria-hidden', 'true');

    const thumb = document.createElement('div');
    thumb.className = 'skeleton-thumb';

    const info = document.createElement('div');
    info.className = 'skeleton-info';

    const titleLine1 = document.createElement('div');
    titleLine1.className = 'skeleton-line skeleton-title-1';

    const titleLine2 = document.createElement('div');
    titleLine2.className = 'skeleton-line skeleton-title-2';

    const metaLine = document.createElement('div');
    metaLine.className = 'skeleton-line skeleton-meta';

    info.append(titleLine1, titleLine2, metaLine);
    card.append(thumb, info);
    return card;
}

function createPlayMetaIcon(): SVGSVGElement {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'video-meta-icon');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.4');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    const polygon = document.createElementNS(svgNS, 'polygon');
    polygon.setAttribute('points', '4.5,3 12.5,8 4.5,13');
    svg.appendChild(polygon);

    return svg;
}

function createVideoCard(video: DeckVideoItem): HTMLAnchorElement {
    const link = document.createElement('a');
    link.className = 'video-card';
    link.href = video.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'video-thumb-wrap';

    if (video.thumbnail) {
        const img = document.createElement('img');
        img.className = 'video-thumb';
        img.src = video.thumbnail;
        img.alt = '';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => {
            img.remove();
        });
        thumbWrap.appendChild(img);
    }

    if (video.durationText) {
        const durationBadge = document.createElement('span');
        durationBadge.className = 'video-duration';
        durationBadge.textContent = video.durationText;
        thumbWrap.appendChild(durationBadge);
    }

    const details = document.createElement('div');
    details.className = 'video-details';

    const titleEl = document.createElement('div');
    titleEl.className = 'video-title';
    titleEl.textContent = video.title;
    titleEl.title = video.title;

    details.appendChild(titleEl);

    if (video.viewCountText || video.publishedTimeText) {
        const metaEl = document.createElement('div');
        metaEl.className = 'video-meta';

        if (video.viewCountText) {
            const viewsSpan = document.createElement('span');
            viewsSpan.className = 'video-views';
            viewsSpan.append(createPlayMetaIcon(), document.createTextNode(video.viewCountText));
            metaEl.appendChild(viewsSpan);
        }

        if (video.publishedTimeText) {
            const timeSpan = document.createElement('span');
            timeSpan.className = 'video-time';
            timeSpan.textContent = video.publishedTimeText;
            metaEl.appendChild(timeSpan);
        }

        details.appendChild(metaEl);
    }

    link.append(thumbWrap, details);
    return link;
}

function createActionButton(
    label: string,
    ariaLabel: string,
    extraClassName = ''
): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = extraClassName ? `column-action-btn ${extraClassName}` : 'column-action-btn';
    btn.textContent = label;
    btn.title = ariaLabel;
    btn.setAttribute('aria-label', ariaLabel);
    btn.draggable = false;
    return btn;
}

export function createChannelColumn(
    options: ChannelColumnOptions
): ChannelColumnComponent {
    const { column } = options;
    const msg = getDeckMessages(options.locale ?? DEFAULT_LOCALE);
    const { channelId: columnId } = column;

    const section = document.createElement('section');
    section.className = 'deck-column';
    section.dataset.columnId = columnId;

    const header = document.createElement('header');
    header.className = 'column-header';
    header.draggable = true;

    const channelGroup = document.createElement('div');
    channelGroup.className = 'column-channel';

    const avatar = createChannelAvatarElement(
        column.title,
        column.avatar,
        'column-avatar-wrap',
        'avatar-img'
    );

    const titleEl = document.createElement('h3');
    titleEl.className = 'column-title';
    titleEl.textContent = column.title || column.handle || columnId;
    titleEl.title = titleEl.textContent;

    const newContentDot = createNewContentDot(msg.sidebarNewContent);
    newContentDot.hidden = true;
    channelGroup.append(avatar, titleEl, newContentDot);

    const actionsGroup = document.createElement('div');
    actionsGroup.className = 'column-actions';

    const btnMoveLeft = createActionButton('←', msg.moveLeftAria);
    const btnMoveRight = createActionButton('→', msg.moveRightAria);
    const btnRefresh = createActionButton('↻', msg.refreshColumnAria);
    const btnRemove = createActionButton('✕', msg.removeColumnAria, 'column-action-remove');

    actionsGroup.append(btnMoveLeft, btnMoveRight, btnRefresh, btnRemove);
    header.append(channelGroup, actionsGroup);

    const body = document.createElement('div');
    body.className = 'column-body';

    section.append(header, body);

    btnMoveLeft.addEventListener('click', (event: MouseEvent) => {
        event.stopPropagation();
        options.onMoveStep(columnId, -1);
    });
    btnMoveRight.addEventListener('click', (event: MouseEvent) => {
        event.stopPropagation();
        options.onMoveStep(columnId, 1);
    });
    btnRefresh.addEventListener('click', (event: MouseEvent) => {
        event.stopPropagation();
        options.onRefresh(columnId);
    });
    btnRemove.addEventListener('click', (event: MouseEvent) => {
        event.stopPropagation();
        options.onRemove(columnId);
    });

    function setPosition(index: number, totalCount: number): void {
        btnMoveLeft.disabled = index <= 0;
        btnMoveRight.disabled = index >= totalCount - 1;
    }

    function renderLoading(): void {
        const list = document.createElement('div');
        list.className = 'skeleton-list';
        for (let i = 0; i < SKELETON_COUNT; i++) {
            list.appendChild(createSkeletonCard());
        }
        body.replaceChildren(list);
    }

    function renderEmpty(): void {
        const box = document.createElement('div');
        box.className = 'column-state';
        const text = document.createElement('p');
        text.className = 'column-state-text';
        text.textContent = msg.noVideos;
        box.appendChild(text);
        body.replaceChildren(box);
    }

    function renderError(message: string): void {
        const box = document.createElement('div');
        box.className = 'column-state';

        const text = document.createElement('p');
        text.className = 'column-state-text';
        text.textContent = message;

        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'retry-btn';
        retryBtn.textContent = msg.retry;
        retryBtn.addEventListener('click', () => {
            options.onRetry(columnId);
        });

        box.append(text, retryBtn);
        body.replaceChildren(box);
    }

    function renderReady(
        videos: readonly DeckVideoItem[],
        hasMore: boolean,
        isLoadingMore = false
    ): void {
        if (videos.length === 0) {
            renderEmpty();
            return;
        }

        const fragment = document.createDocumentFragment();
        const list = document.createElement('div');
        list.className = 'video-list';

        for (const video of videos) {
            list.appendChild(createVideoCard(video));
        }

        fragment.appendChild(list);

        if (hasMore) {
            const loadMoreBtn = document.createElement('button');
            loadMoreBtn.type = 'button';
            loadMoreBtn.className = 'column-load-more';
            loadMoreBtn.disabled = isLoadingMore;

            if (isLoadingMore) {
                const spinner = document.createElement('span');
                spinner.className = 'btn-spinner';
                spinner.setAttribute('aria-hidden', 'true');
                const label = document.createElement('span');
                label.textContent = msg.loadingMore;
                loadMoreBtn.append(spinner, label);
            } else {
                loadMoreBtn.textContent = msg.loadMore;
            }

            loadMoreBtn.addEventListener('click', () => {
                options.onLoadMore(columnId);
            });
            fragment.appendChild(loadMoreBtn);
        }

        body.replaceChildren(fragment);
    }

    function setState(state: ColumnViewState): void {
        switch (state.status) {
            case 'loading':
                renderLoading();
                break;
            case 'ready':
                renderReady(state.videos, state.hasMore, state.isLoadingMore);
                break;
            case 'empty':
                renderEmpty();
                break;
            case 'error':
                renderError(state.message);
                break;
        }
    }

    let highlightTimer: number | null = null;

    function flashHighlight(): void {
        if (highlightTimer !== null) {
            window.clearTimeout(highlightTimer);
            highlightTimer = null;
        }
        section.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        section.classList.remove('is-highlighted');
        void section.offsetWidth;
        section.classList.add('is-highlighted');

        highlightTimer = window.setTimeout(() => {
            section.classList.remove('is-highlighted');
            highlightTimer = null;
        }, 1200);
    }

    function destroy(): void {
        if (highlightTimer !== null) {
            window.clearTimeout(highlightTimer);
            highlightTimer = null;
        }
    }

    setPosition(options.index, options.totalCount);
    setState({ status: 'loading' });

    return {
        columnId,
        element: section,
        setPosition,
        setState,
        setHasNewContent: (hasNewContent) => { newContentDot.hidden = !hasNewContent; },
        flashHighlight,
        destroy
    };
}
