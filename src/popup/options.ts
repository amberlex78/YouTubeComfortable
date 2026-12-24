import {
    MAX_BACKUP_FILE_BYTES,
    parseBackupJson,
    type BackupErrorCode,
    type BackupSectionKey,
    type ParsedBackup
} from '../shared/backup-schema';
import {
    formatBackupFeedCount,
    formatBackupGroupCount,
    formatMessage,
    getBackupMessages,
    resolveLocale,
    type BackupMessages,
    type SupportedLocale
} from '../shared/i18n';
import {
    exportStorageSnapshot,
    importStorageSnapshot,
    loadDeckState,
    loadSettingsState,
    subscribeDeckState
} from '../shared/storage';
import type { DeckState } from '../shared/types';

function queryRequired<T extends HTMLElement>(selector: string): T {
    const element = document.querySelector<T>(selector);
    if (!element) {
        throw new Error(`Missing options element ${selector}`);
    }
    return element;
}

function formatDeckSummary(
    locale: SupportedLocale,
    messages: BackupMessages,
    columnCount: number,
    groupCount: number
): string {
    if (columnCount === 0 && groupCount === 0) {
        return messages.sectionDeckEmpty;
    }
    return formatMessage(messages.sectionDeckSummary, {
        feeds: formatBackupFeedCount(locale, columnCount),
        groups: formatBackupGroupCount(locale, groupCount)
    });
}

function formatExportedDate(locale: SupportedLocale, isoDate: string): string {
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) {
        return isoDate;
    }
    try {
        return new Intl.DateTimeFormat(locale, {
            dateStyle: 'medium',
            timeStyle: 'short'
        }).format(parsed);
    } catch {
        return isoDate;
    }
}

function getSectionLabel(messages: BackupMessages, section: BackupSectionKey): string {
    return section === 'settings' ? messages.sectionSettingsLabel : messages.sectionDeckLabel;
}

function formatParseError(
    messages: BackupMessages,
    error: BackupErrorCode,
    details?: { section?: BackupSectionKey; version?: unknown }
): string {
    switch (error) {
        case 'fileTooLarge':
            return messages.errorFileTooLarge;
        case 'invalidJson':
            return messages.errorInvalidJson;
        case 'invalidFormat':
            return messages.errorInvalidFormat;
        case 'unsupportedFormatVersion':
            return formatMessage(messages.errorUnsupportedFormatVersion, {
                version: details?.version === undefined ? '?' : String(details.version)
            });
        case 'noSupportedSections':
            return messages.errorNoSupportedSections;
        case 'invalidSection':
            return formatMessage(messages.errorInvalidSection, {
                section: details?.section ? getSectionLabel(messages, details.section) : '?'
            });
        case 'unsupportedSectionVersion':
            return formatMessage(messages.errorUnsupportedSectionVersion, {
                section: details?.section ? getSectionLabel(messages, details.section) : '?',
                version: details?.version === undefined ? '?' : String(details.version)
            });
    }
}

function triggerJsonDownload(json: string, filename: string): void {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function initOptionsPage(): Promise<void> {
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = (): void => {
        document.documentElement.classList.toggle('dark', systemTheme.matches);
    };
    applyTheme();
    systemTheme.addEventListener('change', applyTheme);
    window.addEventListener(
        'pagehide',
        () => systemTheme.removeEventListener('change', applyTheme),
        { once: true }
    );

    const browserLocale = resolveLocale(
        chrome.i18n?.getUILanguage?.() || navigator.language
    );

    let locale: SupportedLocale = browserLocale;
    let loadFailed = false;
    try {
        const settingsState = await loadSettingsState(browserLocale);
        locale = settingsState.locale;
    } catch {
        loadFailed = true;
    }

    document.documentElement.lang = locale;
    const messages = getBackupMessages(locale);
    document.title = messages.pageTitle;

    const pageTitle = queryRequired<HTMLElement>('#page-title');
    const pageSubtitle = queryRequired<HTMLElement>('#page-subtitle');
    const pageError = queryRequired<HTMLElement>('#page-error');

    const exportHeading = queryRequired<HTMLElement>('#export-heading');
    const exportDescription = queryRequired<HTMLElement>('#export-description');
    const exportSettingsCheckbox = queryRequired<HTMLInputElement>('#export-settings');
    const exportSettingsLabel = queryRequired<HTMLElement>('#export-settings-label');
    const exportSettingsMeta = queryRequired<HTMLElement>('#export-settings-meta');
    const exportDeckCheckbox = queryRequired<HTMLInputElement>('#export-deck');
    const exportDeckLabel = queryRequired<HTMLElement>('#export-deck-label');
    const exportDeckMeta = queryRequired<HTMLElement>('#export-deck-meta');
    const btnExport = queryRequired<HTMLButtonElement>('#btn-export');
    const exportStatus = queryRequired<HTMLElement>('#export-status');
    const exportError = queryRequired<HTMLElement>('#export-error');

    const importHeading = queryRequired<HTMLElement>('#import-heading');
    const importDescription = queryRequired<HTMLElement>('#import-description');
    const importDropzone = queryRequired<HTMLElement>('#import-dropzone');
    const fileInput = queryRequired<HTMLInputElement>('#import-file-input');
    const btnChooseFile = queryRequired<HTMLButtonElement>('#btn-choose-file');
    const importDropHint = queryRequired<HTMLElement>('#import-drop-hint');
    const importError = queryRequired<HTMLElement>('#import-error');
    const importStatus = queryRequired<HTMLElement>('#import-status');

    const importPreview = queryRequired<HTMLElement>('#import-preview');
    const previewHeading = queryRequired<HTMLElement>('#preview-heading');
    const previewMeta = queryRequired<HTMLElement>('#preview-meta');
    const previewWarnings = queryRequired<HTMLElement>('#preview-warnings');
    const previewSectionsLabel = queryRequired<HTMLElement>('#preview-sections-label');
    const previewSections = queryRequired<HTMLElement>('#preview-sections');
    const previewReplaceNotice = queryRequired<HTMLElement>('#preview-replace-notice');
    const btnImportCancel = queryRequired<HTMLButtonElement>('#btn-import-cancel');
    const btnImportConfirm = queryRequired<HTMLButtonElement>('#btn-import-confirm');

    pageTitle.textContent = messages.heading;
    pageSubtitle.textContent = messages.subtitle;
    exportHeading.textContent = messages.exportTitle;
    exportDescription.textContent = messages.exportDescription;
    exportSettingsLabel.textContent = messages.sectionSettingsLabel;
    exportSettingsMeta.textContent = messages.sectionSettingsHint;
    exportDeckLabel.textContent = messages.sectionDeckLabel;
    btnExport.textContent = messages.exportButton;

    importHeading.textContent = messages.importTitle;
    importDescription.textContent = messages.importDescription;
    btnChooseFile.textContent = messages.chooseFileButton;
    importDropHint.textContent = messages.dropzoneLabel;
    previewHeading.textContent = messages.previewTitle;
    previewSectionsLabel.textContent = messages.previewSectionsLabel;
    previewReplaceNotice.textContent = messages.replaceWarning;
    btnImportCancel.textContent = messages.cancelButton;
    btnImportConfirm.textContent = messages.confirmImportButton;

    if (loadFailed) {
        pageError.textContent = messages.loadError;
        pageError.hidden = false;
    }

    function setBanner(el: HTMLElement, text?: string): void {
        if (text) {
            el.textContent = text;
            el.hidden = false;
        } else {
            el.textContent = '';
            el.hidden = true;
        }
    }

    function renderDeckExportMeta(deck: DeckState): void {
        exportDeckMeta.textContent = formatDeckSummary(
            locale,
            messages,
            deck.columns.length,
            deck.groups.length
        );
    }

    let receivedDeckUpdate = false;
    const unsubscribeDeck = subscribeDeckState((deck) => {
        receivedDeckUpdate = true;
        renderDeckExportMeta(deck);
    });
    window.addEventListener('pagehide', unsubscribeDeck, { once: true });

    void loadDeckState()
        .then((deck) => {
            if (!receivedDeckUpdate) {
                renderDeckExportMeta(deck);
            }
        })
        .catch(() => {
            exportDeckMeta.textContent = '';
        });

    let isExporting = false;
    let isImporting = false;
    let pendingImport: {
        filename: string;
        backup: ParsedBackup;
        checkboxes: Map<BackupSectionKey, HTMLInputElement>;
    } | null = null;

    function getSelectedExportSections(): BackupSectionKey[] {
        const sections: BackupSectionKey[] = [];
        if (exportSettingsCheckbox.checked) sections.push('settings');
        if (exportDeckCheckbox.checked) sections.push('deck');
        return sections;
    }

    function syncExportButtonState(): void {
        btnExport.disabled = isExporting || getSelectedExportSections().length === 0;
        btnExport.textContent = isExporting ? messages.exportingButton : messages.exportButton;
    }

    exportSettingsCheckbox.addEventListener('change', syncExportButtonState);
    exportDeckCheckbox.addEventListener('change', syncExportButtonState);
    syncExportButtonState();

    btnExport.addEventListener('click', () => {
        void handleExport();
    });

    async function handleExport(): Promise<void> {
        const sections = getSelectedExportSections();
        if (isExporting || sections.length === 0) return;

        isExporting = true;
        syncExportButtonState();
        setBanner(exportStatus);
        setBanner(exportError);

        try {
            const extensionVersion = chrome.runtime.getManifest?.().version ?? '';
            const snapshot = await exportStorageSnapshot({
                sections,
                extensionVersion
            });
            triggerJsonDownload(snapshot.json, snapshot.filename);
            setBanner(
                exportStatus,
                formatMessage(messages.exportSuccess, { filename: snapshot.filename })
            );
        } catch {
            setBanner(exportError, messages.exportError);
        } finally {
            isExporting = false;
            syncExportButtonState();
        }
    }

    function getSelectedImportSections(): BackupSectionKey[] {
        if (!pendingImport) return [];
        const sections: BackupSectionKey[] = [];
        for (const [key, checkbox] of pendingImport.checkboxes) {
            if (checkbox.checked) sections.push(key);
        }
        return sections;
    }

    function syncImportControls(): void {
        const selectedCount = getSelectedImportSections().length;
        btnChooseFile.disabled = isImporting;
        btnImportCancel.disabled = isImporting;
        btnImportConfirm.disabled = isImporting || !pendingImport || selectedCount === 0;
        btnImportConfirm.textContent = isImporting
            ? messages.importingButton
            : messages.confirmImportButton;
        if (pendingImport) {
            for (const checkbox of pendingImport.checkboxes.values()) {
                checkbox.disabled = isImporting;
            }
        }
    }

    function clearPreview(restoreFocus = false): void {
        pendingImport = null;
        previewMeta.replaceChildren();
        previewSections.replaceChildren();
        setBanner(previewWarnings);
        importPreview.hidden = true;
        syncImportControls();
        if (restoreFocus) {
            btnChooseFile.focus();
        }
    }

    function renderPreview(filename: string, backup: ParsedBackup): void {
        const metaLines: string[] = [
            formatMessage(messages.previewFileName, { filename })
        ];
        if (backup.exportedAt) {
            metaLines.push(
                formatMessage(messages.previewExportedAt, {
                    date: formatExportedDate(locale, backup.exportedAt)
                })
            );
        }
        if (backup.extensionVersion) {
            metaLines.push(
                formatMessage(messages.previewExtensionVersion, {
                    version: backup.extensionVersion
                })
            );
        }

        previewMeta.replaceChildren(
            ...metaLines.map((line) => {
                const p = document.createElement('p');
                p.textContent = line;
                return p;
            })
        );

        if (backup.warnings.length > 0) {
            setBanner(
                previewWarnings,
                formatMessage(messages.unknownDataWarning, {
                    count: backup.warnings.length
                })
            );
        } else {
            setBanner(previewWarnings);
        }

        const checkboxes = new Map<BackupSectionKey, HTMLInputElement>();
        const rows: HTMLLabelElement[] = [];

        for (const section of backup.availableSections) {
            const row = document.createElement('label');
            row.className = 'option-row';

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.className = 'option-checkbox';
            checkbox.checked = true;
            checkbox.addEventListener('change', syncImportControls);
            checkboxes.set(section, checkbox);

            const textWrap = document.createElement('span');
            textWrap.className = 'option-text';

            const label = document.createElement('span');
            label.className = 'option-label';
            label.textContent = getSectionLabel(messages, section);

            const meta = document.createElement('span');
            meta.className = 'option-meta';
            meta.textContent =
                section === 'settings'
                    ? messages.sectionSettingsHint
                    : formatDeckSummary(
                          locale,
                          messages,
                          backup.summary.columnCount,
                          backup.summary.groupCount
                      );

            textWrap.append(label, meta);
            row.append(checkbox, textWrap);
            rows.push(row);
        }

        previewSections.replaceChildren(...rows);
        pendingImport = { filename, backup, checkboxes };
        importPreview.hidden = false;
        syncImportControls();
        btnImportCancel.focus();
    }

    async function handleSelectedFile(file: File): Promise<void> {
        if (isImporting) return;

        setBanner(importError);
        setBanner(importStatus);
        clearPreview();

        if (file.size > MAX_BACKUP_FILE_BYTES) {
            setBanner(importError, messages.errorFileTooLarge);
            return;
        }

        let rawText: string;
        try {
            rawText = await file.text();
        } catch {
            setBanner(importError, messages.errorFileRead);
            return;
        }

        const result = parseBackupJson(rawText);
        if (!result.ok) {
            setBanner(importError, formatParseError(messages, result.error, result.details));
            return;
        }

        renderPreview(file.name, result.backup);
    }

    btnChooseFile.addEventListener('click', () => {
        if (!isImporting) {
            fileInput.click();
        }
    });

    fileInput.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        fileInput.value = '';
        if (file) {
            void handleSelectedFile(file);
        }
    });

    const preventDragDefault = (event: DragEvent): void => {
        event.preventDefault();
        event.stopPropagation();
    };

    importDropzone.addEventListener('dragenter', (event) => {
        preventDragDefault(event);
        if (!isImporting) {
            importDropzone.classList.add('is-dragover');
        }
    });

    importDropzone.addEventListener('dragover', (event) => {
        preventDragDefault(event);
        if (!isImporting) {
            importDropzone.classList.add('is-dragover');
        }
    });

    importDropzone.addEventListener('dragleave', (event) => {
        preventDragDefault(event);
        if (!importDropzone.contains(event.relatedTarget as Node | null)) {
            importDropzone.classList.remove('is-dragover');
        }
    });

    importDropzone.addEventListener('drop', (event) => {
        preventDragDefault(event);
        importDropzone.classList.remove('is-dragover');
        if (isImporting) return;
        const file = event.dataTransfer?.files?.[0];
        if (file) {
            void handleSelectedFile(file);
        }
    });

    btnImportCancel.addEventListener('click', () => {
        if (!isImporting) {
            clearPreview(true);
        }
    });

    btnImportConfirm.addEventListener('click', () => {
        void handleConfirmImport();
    });

    async function handleConfirmImport(): Promise<void> {
        if (isImporting || !pendingImport) return;
        const sections = getSelectedImportSections();
        if (sections.length === 0) return;

        isImporting = true;
        setBanner(importError);
        setBanner(importStatus);
        syncImportControls();

        try {
            await importStorageSnapshot({
                parsed: pendingImport.backup,
                sections
            });
            clearPreview(true);
            setBanner(importStatus, messages.importSuccess);
        } catch {
            setBanner(importError, messages.errorWriteFailed);
        } finally {
            isImporting = false;
            syncImportControls();
        }
    }
}

void initOptionsPage();
