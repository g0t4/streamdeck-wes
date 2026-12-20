import { KeyAction } from "@elgato/streamdeck";
import { streamDeck } from "@elgato/streamdeck";
const logger = streamDeck.logger.createScope("titles");
import { TriggerMacroSettings } from "./macro";
import * as hyperactiv from "hyperactiv";

export const config = hyperactiv.default.observe({
    ask: {
        rag: {
            enabled: false,
        },
        predictions: {
            model: "",
            enabled: false,
        },
        rewrite: {
            model: "",
        },
        agents: {
            model: "",
        },
        qwen: {
            predictions_reasoning_level: "",
            rewrite_reasoning_level: "",
            agents_reasoning_level: "",
        },
        gemma4: {
            predictions_reasoning_level: "",
            rewrite_reasoning_level: "",
            agents_reasoning_level: "",
        },
        deepseek: {
            predictions_reasoning_level: "",
            rewrite_reasoning_level: "",
            agents_reasoning_level: "",
        },
        inkling2: {
            predictions_reasoning_level: "",
            rewrite_reasoning_level: "",
            agents_reasoning_level: "",
        }, 
        gptoss: {
            predictions_reasoning_level: "",
            rewrite_reasoning_level: "",
            agents_reasoning_level: "",
        }, 
        glm: {
            predictions_reasoning_level: "",
            rewrite_reasoning_level: "",
            agents_reasoning_level: "",
        },
        glimmer: {
            predictions_reasoning_level: "",
            rewrite_reasoning_level: "",
            agents_reasoning_level: "",
        }
    }
});

const black_svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72"><rect width="100%" height="100%" fill="black"/></svg>`;
const black_dataUrl = `data:image/svg+xml;base64,${Buffer.from(black_svg).toString('base64')}`;

// dotfiles wes palette (tools/wes_package/wes/syntax/palette.yaml):
//   diff_add: #a6e3a1 (bright green), diff_delete: #f38ba8 (pink),
//   background: #1f2229 (dark)
// setTitle() has no font-color option, so the ON text is baked into the
// image in the palette background color instead of using the overlay title.
function enabledButtonDataUrl(fillColor: string, firstLine: string, secondLine?: string, fontSize: number = 20, textColor: string = "#1f2229"): string {
    const hasSecondLine = secondLine !== undefined;
    const firstLineY = hasSecondLine ? 30 : 42;
    const secondLineText = hasSecondLine ? `<text x="36" y="54" text-anchor="middle" font-family="sans-serif" font-size="${fontSize}" font-weight="bold" fill="${textColor}">${secondLine}</text>` : "";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72"><rect width="100%" height="100%" fill="${fillColor}"/><text x="36" y="${firstLineY}" text-anchor="middle" font-family="sans-serif" font-size="${fontSize}" font-weight="bold" fill="${textColor}">${firstLine}</text>${secondLineText}</svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}
const rag_on_dataUrl = enabledButtonDataUrl("#a6e3a1", "Semantic", "Grep", 18);
const rag_off_dataUrl = enabledButtonDataUrl("black", "Semantic", "Grep", 18, "#ffffff");
const fim_on_dataUrl = enabledButtonDataUrl("#f38ba8", "Edit", "Predict", 18);
const fim_off_dataUrl = enabledButtonDataUrl("black", "Edit", "Predict", 18, "#ffffff");

export function update_dynamic_button(action: KeyAction<TriggerMacroSettings>, settings: TriggerMacroSettings) {
    // TODO if any issues from hyperactiv, rip it out and put back the simple loop on settings changes... for 3 buttons is perfectly fine!
    if (action.hyperactiv_state) {
        // logger.debug("Dispose previous state");
        // FYI I am not making settings reactive, not even sure that would be possible/feasible...
        // instead, when the dynamic_type changes, dispose of prior computation and setup new computation 
        // dynamic_type RARELY changes so NBD (no need to complicate this with making the settings reactive!)
        // TODO IIAC attaching the state to the action is the right spot (per button, right?)
        // FYI can verify this works by changing dynamic_type... without this dispose, you'll see extra flicker from previous computations firing before the most recent computation (last added) fires and then updates correctly.. so they appear to fire in ORDER
        //  anyways once you dispose of prior computations, the flickering goes away
        hyperactiv.default.dispose(action.hyperactiv_state);
        delete action.hyperactiv_state;
    }
    action.hyperactiv_state = hyperactiv.default.computed(() => {
        const type = settings.dynamic_type;
        if (!type) {
            return;
        }

        function agent_selection(model: string, title_prefix: string) {
            function configureActionFromModel(model_prefix: string, iconPath: string): boolean {
                if (!model.startsWith(model_prefix))
                    return false;
                action.setImage(iconPath);
                const version = model.replace(model_prefix, "");
                action.setTitle(`${title_prefix}${version}`);
                return true;
            }
            function else_default() {
                action.setTitle(`${title_prefix}${model}`);
                action.setImage(black_dataUrl);
            }
            configureActionFromModel("qwen", "./icons/qwen.svg")
                || configureActionFromModel("gptoss", "./icons/openai-light.svg")
                || configureActionFromModel("gemma", "./icons/250px-Gemma_icon.png")
                || configureActionFromModel("deepseek", "./icons/deepseek-whale-only.svg.png")
                || configureActionFromModel("glm", "./icons/glm.svg")
                || configureActionFromModel("glimmer", "./icons/muse-orbit.png")
                // leave inkling2 to use text only
                || else_default()
        }
        try {
            if (type == "predictions_model") {
                agent_selection(config?.ask?.predictions?.model, "pred/")
            }
            else if (type == "rewrite_model") {
                agent_selection(config?.ask?.rewrite?.model, "re/")
            }
            else if (type == "agents_model") {
                agent_selection(config?.ask?.agents?.model, "agents/")
            }
            else if (type == "rewrite_reasoning_level") {
                const model = config?.ask?.rewrite?.model;
                const level = (config?.ask as any)[model].rewrite_reasoning_level || "";
                const displayLevel = level ? level.toUpperCase() : "—";
                action.setTitle(displayLevel);
                action.setImage(black_dataUrl);
            }
            else if (type == "predictions_reasoning_level") {
                const model = config?.ask?.predictions?.model;
                const level = (config?.ask as any)[model].predictions_reasoning_level || "";
                const displayLevel = level ? level.toUpperCase() : "—";
                action.setTitle(displayLevel);
                action.setImage(black_dataUrl);
            }
            else if (type == "agents_reasoning_level") {
                const model = config?.ask?.agents?.model;
                const level = (config?.ask as any)[model].agents_reasoning_level || "";
                const displayLevel = level ? level.toUpperCase() : "—";
                action.setTitle(displayLevel);
                action.setImage(black_dataUrl);
            }
            else if (type == "rag") {
                const isRagEnabled = config?.ask?.rag?.enabled ?? false;
                if (isRagEnabled) {
                    action.setTitle("");
                    action.setImage(rag_on_dataUrl);
                } else {
                    action.setTitle("");
                    action.setImage(rag_off_dataUrl);
                }
            }
            else if (type == "fim") {
                const isFimEnabled = config?.ask?.predictions?.enabled ?? false;
                if (isFimEnabled) {
                    action.setTitle("");
                    action.setImage(fim_on_dataUrl);
                } else {
                    action.setTitle("");
                    action.setImage(fim_off_dataUrl);
                }
            }
            else if (type == "none") {
                action.setTitle("none");
                action.setImage(black_dataUrl);
            }
            else {
                if (type.length > 8) {
                    // split every 8th char so it shows well enough
                    const split = type.match(/.{1,8}/g)?.join('\n');
                    action.setTitle(split ?? type, {});
                }
                else {
                    action.setTitle('TODO\n' + type, {});
                }
                action.setImage(black_dataUrl);
            }
        } catch (error) {
            logger.error(`💩 Holy crap, something went wrong: ${error}`);
        }
    });
}
