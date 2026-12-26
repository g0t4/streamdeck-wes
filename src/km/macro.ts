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

        // FYI there are TWO button types:
        // - dynamic_type buttons
        //   specifies an action that maps to code in neovim (could be expanded later but for now is a neovim only scenario)
        //   also maps to how to show the button (hence dynamic type)
        // - KM macro buttons
        //   if NONE for dynamic_type (not set / or literally NONE value which might also be not set IIRC)
        //   then settings.macro_uuid + settings.parameter (optional) define what to run
        //   this includes 'Run HS Lua...' macro + parameter has smth like `StreamDeckDmxOff()` 
        //   but there are also other macros I have setup like 'nvim - normal mode' ... that dispatches by typing parameter
        //     this macro should just be folded into this plugin IMO and hard code the action under a dynamic type button
        //   long term I'd rather just hardcode actions here and pick from a list of types and not even bother with KM macros
        //   BUT, I am also using this button as a bridge to my own KM macro trigger... so no pressure to do that any time soon (or maybe not at all) 
        //   
        streamDeck.logger.info(`dynamic_type: ${settings.dynamic_type}`);
        streamDeck.logger.info(`parameter = ${settings.parameter}`);

        // * if dynamic_type is set then we won't be using KM macro, nor parameter values
        const nvimExpression = dynamicTypeToNvimExpr(settings.dynamic_type);
        streamDeck.logger.info(`nvimExpression = ${nvimExpression}`);
        if (nvimExpression) {
            const sent = await NvimHelper.execute(nvimExpression);
            if (sent) {
                return;
            }
            streamDeck.logger.error("NVIM send failed... see logs above");
            await ev.action.showAlert();
            return; // FYI DO NOT FALLBACK TO KM macros on these buttons... just fail sending and stop
        }

        // * ELSE this is a Keyboard Maestro macro trigger button with an optional parameter to pass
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
