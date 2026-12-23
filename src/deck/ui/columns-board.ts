import type { SupportedLocale } from '../../shared/i18n';
import type { DeckColumnConfig } from '../../shared/types';
import {
    createChannelColumn,
    type ChannelColumnComponent,
    type ColumnViewState
} from './channel-column';

export interface ColumnsBoardOptions {
    locale: SupportedLocale;
    onMoveColumn: (fromColumnId: string, toColumnId: string) => void;
    onMoveStep: (columnId: string, direction: -1 | 1) => void;
    onRefreshColumn: (columnId: string) => void;
    onRemoveColumn: (columnId: string) => void;
    onLoadMoreColumn: (columnId: string) => void;
    onRetryColumn: (columnId: string) => void;
    onColumnMounted?: (column: DeckColumnConfig) => void;
    onColumnUnmounted?: (columnId: string) => void;
}

export interface ColumnsBoard {
    readonly element: HTMLElement;
    syncColumns: (columns: readonly DeckColumnConfig[]) => void;
    setColumnState: (columnId: string, state: ColumnViewState) => void;
    setUpdatedChannels: (channelIds: ReadonlySet<string>) => void;
    focusColumn: (columnId: string) => void;
}

export function createColumnsBoard(options: ColumnsBoardOptions): ColumnsBoard {
    const board = document.createElement('div');
    board.className = 'columns-board';
    board.hidden = true;

    const columnMap = new Map<string, ChannelColumnComponent>();
    let orderedColumnIds: string[] = [];
    let draggedColumnId: string | null = null;
    let activeDropTarget: HTMLElement | null = null;

    function clearDropIndicator(): void {
        if (activeDropTarget) {
            activeDropTarget.classList.remove('drop-before', 'drop-after');
            activeDropTarget = null;
        }
    }

    function clearDragState(): void {
        clearDropIndicator();
        if (draggedColumnId) {
            columnMap.get(draggedColumnId)?.element.classList.remove('is-dragging');
            draggedColumnId = null;
        }
    }

    board.addEventListener('dragstart', (event: DragEvent) => {
        const target = event.target;
        if (!(target instanceof Element)) {
            return;
        }

        const header = target.closest('.column-header');
        const colEl = target.closest<HTMLElement>('[data-column-id]');
        if (!header || !colEl || target.closest('.column-actions')) {
            event.preventDefault();
            return;
        }

        const columnId = colEl.dataset.columnId;
        if (!columnId) {
            event.preventDefault();
            return;
        }

        draggedColumnId = columnId;
        colEl.classList.add('is-dragging');

        if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', columnId);
        }
    });

    board.addEventListener('dragover', (event: DragEvent) => {
        if (!draggedColumnId) {
            return;
        }

        const target = event.target;
        if (!(target instanceof Element)) {
            return;
        }

        const targetCol = target.closest<HTMLElement>('[data-column-id]');
        if (!targetCol) {
            clearDropIndicator();
            return;
        }

        const targetId = targetCol.dataset.columnId;
        if (!targetId || targetId === draggedColumnId) {
            clearDropIndicator();
            return;
        }

        event.preventDefault();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = 'move';
        }

        const fromIndex = orderedColumnIds.indexOf(draggedColumnId);
        const toIndex = orderedColumnIds.indexOf(targetId);
        if (fromIndex === -1 || toIndex === -1) {
            return;
        }

        if (activeDropTarget && activeDropTarget !== targetCol) {
            activeDropTarget.classList.remove('drop-before', 'drop-after');
        }

        activeDropTarget = targetCol;
        if (fromIndex < toIndex) {
            targetCol.classList.remove('drop-before');
            targetCol.classList.add('drop-after');
        } else {
            targetCol.classList.remove('drop-after');
            targetCol.classList.add('drop-before');
        }
    });

    board.addEventListener('dragleave', (event: DragEvent) => {
        if (!draggedColumnId) {
            return;
        }
        const related = event.relatedTarget;
        if (!(related instanceof Node) || !board.contains(related)) {
            clearDropIndicator();
        }
    });

    board.addEventListener('drop', (event: DragEvent) => {
        if (!draggedColumnId) {
            return;
        }
        event.preventDefault();

        const sourceId = draggedColumnId;
        const target = event.target;
        const targetCol =
            target instanceof Element
                ? target.closest<HTMLElement>('[data-column-id]')
                : activeDropTarget;
        const targetId = targetCol?.dataset.columnId ?? activeDropTarget?.dataset.columnId ?? '';

        clearDragState();

        if (targetId && targetId !== sourceId) {
            options.onMoveColumn(sourceId, targetId);
        }
    });

    board.addEventListener('dragend', () => {
        clearDragState();
    });

    function syncColumns(columns: readonly DeckColumnConfig[]): void {
        const nextIds = columns.map((col) => col.channelId);
        const nextIdSet = new Set(nextIds);

        for (const [colId, comp] of columnMap.entries()) {
            if (!nextIdSet.has(colId)) {
                comp.destroy();
                comp.element.remove();
                columnMap.delete(colId);
                options.onColumnUnmounted?.(colId);
            }
        }

        const newlyMounted: DeckColumnConfig[] = [];
        const totalCount = columns.length;

        for (let i = 0; i < columns.length; i++) {
            const col = columns[i];
            const colId = col.channelId;
            let comp = columnMap.get(colId);

            if (!comp) {
                comp = createChannelColumn({
                    column: col,
                    locale: options.locale,
                    index: i,
                    totalCount,
                    onMoveStep: options.onMoveStep,
                    onRefresh: options.onRefreshColumn,
                    onRemove: options.onRemoveColumn,
                    onLoadMore: options.onLoadMoreColumn,
                    onRetry: options.onRetryColumn
                });
                columnMap.set(colId, comp);
                newlyMounted.push(col);
            } else {
                comp.setPosition(i, totalCount);
            }

            const currentAtSlot = board.children[i];
            if (currentAtSlot !== comp.element) {
                board.insertBefore(comp.element, currentAtSlot ?? null);
            }
        }

        orderedColumnIds = nextIds;
        board.hidden = columns.length === 0;

        for (const col of newlyMounted) {
            options.onColumnMounted?.(col);
        }
    }

    function setColumnState(columnId: string, state: ColumnViewState): void {
        columnMap.get(columnId)?.setState(state);
    }

    function focusColumn(columnId: string): void {
        columnMap.get(columnId)?.flashHighlight();
    }

    return {
        element: board,
        syncColumns,
        setColumnState,
        setUpdatedChannels: (channelIds) => {
            for (const [columnId, column] of columnMap) {
                column.setHasNewContent(channelIds.has(columnId));
            }
        },
        focusColumn
    };
}
