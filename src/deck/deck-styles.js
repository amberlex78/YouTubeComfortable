(() => {
    window.YTComfortableDeckStyles = `
            :host {
                --ytc-bg: var(--yt-spec-base-background, #ffffff);
                --ytc-surface: #ffffff;
                --ytc-surface-elevated: #ffffff;
                --ytc-border: rgba(0, 0, 0, 0.12);
                --ytc-text: var(--yt-spec-text-primary, #0f0f0f);
                --ytc-text-muted: var(--yt-spec-text-secondary, #606060);
                --ytc-hover: rgba(0, 0, 0, 0.05);
                --ytc-accent: #1a73e8;
                --ytc-accent-hover: #1557b0;
                --ytc-accent-soft: rgba(26, 115, 232, 0.1);
                --ytc-input-bg: #f4f6f8;
                --ytc-backdrop: rgba(0, 0, 0, 0.52);

                display: block;
                font-family: "Roboto", system-ui, -apple-system, sans-serif;
                color: var(--ytc-text);
                background: var(--ytc-bg);
            }

            :host([data-dark]) {
                --ytc-bg: var(--yt-spec-base-background, #0f0f0f);
                --ytc-surface: #181818;
                --ytc-surface-elevated: #212121;
                --ytc-border: rgba(255, 255, 255, 0.14);
                --ytc-text: var(--yt-spec-text-primary, #f1f1f1);
                --ytc-text-muted: var(--yt-spec-text-secondary, #aaaaaa);
                --ytc-hover: rgba(255, 255, 255, 0.08);
                --ytc-accent: #3ea6ff;
                --ytc-accent-hover: #65b8ff;
                --ytc-accent-soft: rgba(62, 166, 255, 0.14);
                --ytc-input-bg: #121212;
                --ytc-backdrop: rgba(0, 0, 0, 0.68);
            }

            * {
                box-sizing: border-box;
            }

            .deck-root {
                display: flex;
                flex-direction: column;
                min-height: calc(100vh - var(--ytd-masthead-height, 56px));
                background: var(--ytc-bg);
                color: var(--ytc-text);
            }

            .deck-topbar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 16px;
                padding: 0 24px;
                min-height: 52px;
                border-bottom: 1px solid var(--ytc-border);
                background: var(--ytc-bg);
            }

            .deck-tabs {
                display: flex;
                align-items: stretch;
                align-self: stretch;
                gap: 8px;
            }

            .deck-tab {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                padding: 0 6px;
                margin-bottom: -1px;
                border: none;
                border-bottom: 2px solid var(--ytc-accent);
                background: transparent;
                color: var(--ytc-accent);
                font-family: inherit;
                font-size: 14px;
                font-weight: 500;
                cursor: default;
            }

            .deck-tab svg {
                width: 18px;
                height: 18px;
                flex-shrink: 0;
            }

            .deck-actions {
                display: flex;
                align-items: center;
                gap: 10px;
            }

            .btn-add {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                padding: 8px 16px;
                border-radius: 18px;
                border: 1px solid var(--ytc-accent);
                background: var(--ytc-accent-soft);
                color: var(--ytc-accent);
                font-family: inherit;
                font-size: 13.5px;
                font-weight: 500;
                line-height: 1.2;
                cursor: pointer;
                transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
            }

            .btn-add:hover {
                background: var(--ytc-accent);
                color: #ffffff;
            }

            :host([data-dark]) .btn-add:hover {
                color: #0f0f0f;
            }

            .btn-add:active {
                transform: scale(0.98);
            }

            .btn-add-hero {
                padding: 11px 22px;
                border-radius: 22px;
                font-size: 14.5px;
            }

            .icon-btn {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                width: 36px;
                height: 36px;
                border-radius: 50%;
                border: none;
                background: transparent;
                color: var(--ytc-text-muted);
                font-size: 18px;
                line-height: 1;
                cursor: pointer;
                transition: background-color 0.15s ease, color 0.15s ease;
            }

            .icon-btn:hover {
                background: var(--ytc-hover);
                color: var(--ytc-text);
            }

            .deck-body {
                flex: 1;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 32px 24px;
            }

            .empty-state {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 12px;
                text-align: center;
            }

            .empty-hint {
                margin: 0;
                max-width: 340px;
                color: var(--ytc-text-muted);
                font-size: 13.5px;
                line-height: 1.45;
            }

            /* === Модальне вікно підписок === */
            .modal-backdrop {
                position: fixed;
                inset: 0;
                z-index: 2210;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 20px;
                background: var(--ytc-backdrop);
            }

            .modal-backdrop[hidden] {
                display: none;
            }

            .modal-card {
                display: flex;
                flex-direction: column;
                width: 100%;
                max-width: 500px;
                max-height: min(78vh, 660px);
                border-radius: 16px;
                border: 1px solid var(--ytc-border);
                background: var(--ytc-surface-elevated);
                color: var(--ytc-text);
                box-shadow: 0 18px 48px rgba(0, 0, 0, 0.32);
                overflow: hidden;
            }

            .modal-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                padding: 14px 16px 14px 20px;
                border-bottom: 1px solid var(--ytc-border);
            }

            .modal-title-group {
                display: flex;
                align-items: center;
                gap: 8px;
                min-width: 0;
            }

            .modal-title {
                margin: 0;
                font-size: 16px;
                font-weight: 500;
                white-space: nowrap;
            }

            .modal-count {
                display: inline-flex;
                align-items: center;
                padding: 2px 8px;
                border-radius: 999px;
                background: var(--ytc-hover);
                color: var(--ytc-text-muted);
                font-size: 12px;
                font-weight: 500;
            }

            .modal-count[hidden] {
                display: none;
            }

            .modal-header-actions {
                display: flex;
                align-items: center;
                gap: 4px;
            }

            .modal-search-bar {
                position: relative;
                padding: 12px 16px;
                border-bottom: 1px solid var(--ytc-border);
            }

            .search-input-wrap {
                position: relative;
                display: flex;
                align-items: center;
            }

            .search-icon {
                position: absolute;
                left: 12px;
                width: 16px;
                height: 16px;
                color: var(--ytc-text-muted);
                pointer-events: none;
            }

            .search-input {
                width: 100%;
                height: 38px;
                padding: 0 34px 0 36px;
                border-radius: 10px;
                border: 1px solid var(--ytc-border);
                background: var(--ytc-input-bg);
                color: var(--ytc-text);
                font-family: inherit;
                font-size: 13.5px;
                outline: none;
                transition: border-color 0.15s ease;
            }

            .search-input::placeholder {
                color: var(--ytc-text-muted);
            }

            .search-input:focus {
                border-color: var(--ytc-accent);
            }

            .search-clear {
                position: absolute;
                right: 6px;
                width: 26px;
                height: 26px;
                border: none;
                border-radius: 50%;
                background: transparent;
                color: var(--ytc-text-muted);
                font-size: 14px;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
            }

            .search-clear[hidden] {
                display: none;
            }

            .search-clear:hover {
                background: var(--ytc-hover);
                color: var(--ytc-text);
            }

            .modal-body {
                flex: 1;
                overflow-y: auto;
                min-height: 220px;
            }

            .state-box {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 12px;
                padding: 40px 24px;
                text-align: center;
                color: var(--ytc-text-muted);
                font-size: 13.5px;
                line-height: 1.45;
            }

            .state-box[hidden] {
                display: none;
            }

            .spinner {
                width: 28px;
                height: 28px;
                border-radius: 50%;
                border: 2.5px solid var(--ytc-border);
                border-top-color: var(--ytc-accent);
                animation: ytc-spin 0.75s linear infinite;
            }

            @keyframes ytc-spin {
                to {
                    transform: rotate(360deg);
                }
            }

            .retry-btn {
                padding: 7px 14px;
                border-radius: 16px;
                border: 1px solid var(--ytc-border);
                background: transparent;
                color: var(--ytc-text);
                font-family: inherit;
                font-size: 13px;
                cursor: pointer;
                transition: background-color 0.15s ease;
            }

            .retry-btn:hover {
                background: var(--ytc-hover);
            }

            .channel-list {
                list-style: none;
                margin: 0;
                padding: 6px 8px;
            }

            .channel-list[hidden] {
                display: none;
            }

            .channel-item {
                display: flex;
                align-items: center;
                gap: 12px;
                padding: 8px 10px;
                border-radius: 10px;
                cursor: pointer;
                transition: background-color 0.12s ease;
            }

            .channel-item:hover {
                background: var(--ytc-hover);
            }

            .avatar-wrap {
                position: relative;
                width: 38px;
                height: 38px;
                border-radius: 50%;
                background: var(--ytc-accent-soft);
                color: var(--ytc-accent);
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 15px;
                font-weight: 600;
                flex-shrink: 0;
                overflow: hidden;
            }

            .avatar-img {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                object-fit: cover;
                border-radius: 50%;
            }

            .channel-info {
                flex: 1;
                min-width: 0;
                display: flex;
                flex-direction: column;
                gap: 2px;
            }

            .channel-name {
                font-size: 14px;
                font-weight: 500;
                color: var(--ytc-text);
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            .channel-sub {
                font-size: 12px;
                color: var(--ytc-text-muted);
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
        `;
})();
