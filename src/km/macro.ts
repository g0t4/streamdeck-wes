import {
    action,
    KeyDownEvent,
    SingletonAction,
    WillAppearEvent,
    Action,
    JsonValue,
    SendToPluginEvent,
    TitleParametersDidChangeEvent,
    Target,
    streamDeck,
    DidReceiveSettingsEvent,
} from "@elgato/streamdeck";
import { KeyboardMaestroHelper } from './client';
import { NvimHelper, dynamicTypeToNvimExpr } from '../nvim/client';
import { config, update_dynamic_button } from "./titles";

export type TriggerMacroSettings = {
    macro_uuid?: string;
    parameter?: string;
    dynamic_type?: string;
};

@action({ UUID: "com.wes.streamdeck.km.macro" })
export class TriggerMacro extends SingletonAction<TriggerMacroSettings> {
    override async onWillAppear(ev: WillAppearEvent<TriggerMacroSettings>): Promise<void> {
        update_dynamic_button(ev.action, ev.payload.settings);
    }

    override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<TriggerMacroSettings>): Promise<void> {
        update_dynamic_button(ev.action, ev.payload.settings);
    }

    override async onKeyDown(ev: KeyDownEvent<TriggerMacroSettings>): Promise<void> {
        const { settings } = ev.payload; // used to have settings.macro_uuid from my selection, we don't need that now that we send neovim the code based on the button type! much better

        // * Direct-to-nvim path: send the command to the focused nvim instance.
        //   dynamic_type maps to a known ask-openai action; otherwise the
        //   button's parameter is treated as a raw Lua expression to evaluate.
        //   FYI I would prefer to keep code out of streamdeck buttons... just use dynamic type I think right?
        //    and always map it here? fuck that's a mess too.. oh well...
        const mappedExpression = dynamicTypeToNvimExpr(settings.dynamic_type);
        streamDeck.logger.info(`nvim mappedExpression = ${mappedExpression}`);
        const nvimExpression = mappedExpression ?? settings.parameter;
        streamDeck.logger.info(`nvim settings.parameter = ${settings.parameter}`);
        streamDeck.logger.info(`nvim nvimExpression = ${nvimExpression}`);
        if (nvimExpression) {
            const sent = await NvimHelper.execute(nvimExpression);
            if (sent) {
                return;
            }
            streamDeck.logger.error("NVIM send failed... see logs above");
            await ev.action.showAlert();
            return; // FYI DO NOT FALLBACK TO KM macros on these buttons... just fail sending and stop
        }

        // !!! FOR NVIM buttons, move to using nvim expressions... do not use KM macros unless a really good reason... we don't need indirect bullshit to confuse troubleshooting
        if (!settings.macro_uuid) {
            streamDeck.logger.error("No macro UUID set (and no nvim expression) so there's no handler for this button... aborting.");
            await ev.action.showAlert();
            return;
        }

        await KeyboardMaestroHelper.executeMacro(settings.macro_uuid, settings.parameter);
    }

    async sendMacrosList(ev: SendToPluginEvent<MySendToPlugin, TriggerMacroSettings>) {
        const macroGroups = await KeyboardMaestroHelper.getMacroList();

        // docs on format of options: https://sdpi-components.dev/docs/components/select
        const macrosList = macroGroups.map(g => {
            return {
                label: g.name,
                children: g.macros.map(m => ({
                    label: m.name,
                    value: m.uid
                }))
            };
        });

        // FYI streamDeck.ui.sendToPropertyInspector in v2.0.0 (ui.current is removed in 2, or deprecated)
        streamDeck.ui.current?.sendToPropertyInspector({
            event: ev.payload.event,
            items: macrosList
        })
    }

    override async onSendToPlugin(ev: SendToPluginEvent<MySendToPlugin, TriggerMacroSettings>): Promise<void> {
        if (ev.payload?.event === 'list-macros') {
            this.sendMacrosList(ev);
        }
    }
}

type MySendToPlugin = {
    event: string;
}
