import { closestAny, YT_SELECTORS } from './selectors';

function pauseIfFeatured(target: EventTarget | null): void {
    if (target instanceof HTMLVideoElement && !target.paused && closestAny(target, YT_SELECTORS.channelFeaturedVideo)) {
        target.pause();
    }
}

function onPlayback(event: Event): void {
    pauseIfFeatured(event.target);
}

export function setChannelFeaturedVideoHidden(hidden: boolean): void {
    if (!hidden) {
        document.removeEventListener('play', onPlayback, true);
        document.removeEventListener('timeupdate', onPlayback, true);
        return;
    }

    document.addEventListener('play', onPlayback, true);
    // YouTube can reuse a playing video and assign its trailer context after play.
    document.addEventListener('timeupdate', onPlayback, true);
    document.querySelectorAll('video').forEach(pauseIfFeatured);
}
