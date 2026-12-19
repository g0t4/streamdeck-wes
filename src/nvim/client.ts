import { streamDeck } from "@elgato/streamdeck";
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from "node:fs";
import path from "node:path";
import { homedir } from "os";

const execFileAsync = promisify(execFile);

// hardcoded: Stream Deck's plugin process doesn't inherit the shell PATH, so 'nvim' isn't found (spawn nvim ENOENT)
// only used on my mac so just hardcode
const home = homedir();
const NVIM_PATH = path.join(home, '.nix-profile/bin/nvim');

// * The currently-focused nvim instance writes its socket here on FocusGained.
// * devtools.instances writes these:
const NVIM_DATA_DIR = path.join(home, ".local/share/nvim/ask-openai");
const FOCUSED_NVIM_SOCKET = path.join(NVIM_DATA_DIR, "focused.sock");

function readSocketFile(filePath: string): string | undefined {
    try {
        const content = fs.readFileSync(filePath, "utf8").trim();
        return content || undefined;
    } catch {
        return undefined;
    }
}

export class NvimHelper {
    /**
     * Send a Lua expression to the currently-focused nvim via its RPC socket.
     * Replaces the KM-macro indirection: button -> nvim --server <socket> --remote-expr.
     */
    public static async execute(lua: string): Promise<boolean> {
        try {
            const socket = readSocketFile(FOCUSED_NVIM_SOCKET);
            if (!socket) {
                streamDeck.logger.error("No focused nvim socket. Is nvim running with a socket?");
                return false;
            }

            // Run the Lua in the focused instance via the :NvimFocusedInstance command.
            // No shell, no temp file — the command is passed as a single argv element.
            const cmd = `+NvimFocusedInstance lua ${lua}`;
            // confirmed this works:
            //   nvim --headless -c 'NvimFocusedInstance lua require("ask-openai.config").toggle_agents_model()' -c 'qa!'
            //
            await execFileAsync(NVIM_PATH, ['--headless', cmd, '+qa'],
                { timeout: 10000 });
            return true;
        } catch (error: any) {
            streamDeck.logger.error('Failed to execute nvim expr:', error.message);
            return false;
        }
    }
}

/**
 * Map a Stream Deck button's dynamic_type to the Lua expression that performs
 * the equivalent action in the focused nvim instance. This replaces the old
 * Keyboard Maestro indirection (which just simulated the F-key keystroke).
 */
const ASK_FN = "require('ask-openai.config.local_share')";
export function dynamicTypeToNvimExpr(dynamic_type?: string): string | undefined {
    switch (dynamic_type) {
        case "predictions_model": return `${ASK_FN}.toggle_predictions_model()`;
        case "rewrite_model": return `${ASK_FN}.toggle_rewrite_model()`;
        case "agents_model": return `${ASK_FN}.toggle_agents_model()`;
        case "predictions_reasoning_level": return `${ASK_FN}.cycle_predictions_reasoning_level()`;
        case "rewrite_reasoning_level": return `${ASK_FN}.cycle_rewrite_reasoning_level()`;
        case "agents_reasoning_level": return `${ASK_FN}.cycle_agents_reasoning_level()`;
        case "rag": return `${ASK_FN}.toggle_rag()`;
        case "fim": return `${ASK_FN}.toggle_predictions()`;
        default: return undefined;
    }
}
