import type { SupportedLocale } from '../../shared/i18n';
import type { DeckChannelGroup } from '../../shared/types';
import { createChannelGroupPicker } from './channel-group-picker';
import type { SaveGroupOutcome } from './group-form';

interface PickerOptions {
    locale: SupportedLocale;
    channelId: string;
    isMember: (group: DeckChannelGroup) => boolean;
    onAdd: (groupId: string) => void;
    onCreate: (name: string) => Promise<SaveGroupOutcome>;
    onLayoutChange: () => void;
    onClose: () => void;
}

export function createChannelGroupsPicker(options: PickerOptions) {
    const picker = createChannelGroupPicker({
        ...options,
        mode: 'add',
        onMembership: async (groupId) => {
            options.onAdd(groupId);
            return true;
        }
    });

    return {
        ...picker,
        update: (groups: readonly DeckChannelGroup[]) => picker.update(groups, options.channelId, '')
    };
}
