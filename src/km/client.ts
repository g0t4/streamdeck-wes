import { streamDeck, LogLevel } from "@elgato/streamdeck";
import { exec } from 'child_process';
import { execFile } from 'child_process';
import { promisify } from 'util';
import plist from 'plist'

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);

export interface MacroGroup {
    name: string;
    macros: Macro[];
}

export interface Macro {
    name: string;
    uid: string;
    modified: number;
}

export class KeyboardMaestroHelper {

    public static async getMacroList(): Promise<MacroGroup[]> {
        try {
            // gets xml (plist) data from Keyboard Maestro for all macros (grouped)
            // similar to ~/Library/Application Support/Keyboard Maestro/Keyboard Maestro Engine.plist
            //   PRN if applescript overhead is slow, just go right to the file on disk?
            // FYI asstring returns xml text (w/o this set, you can get binary data)...
            //   if binary is faster, use that
            const script = `tell application "Keyboard Maestro Engine" to getmacros with asstring`;
            const { stdout } = await execAsync(`osascript -e '${script.replace(/'/g, "'\\''")}'`);
            return this.parseMacroGroupsXml(stdout);
        } catch (error: any) {
            streamDeck.logger.error('Fallback also failed:', error.message);
            return [];
        }
    }

    private static parseMacroGroupsXml(output: string): MacroGroup[] {
        let parsedList: any;
        try {
            parsedList = plist.parse(output);
        } catch (e) {
            streamDeck.logger.error('Failed to parse plist:', e);
            return [];
        }

        if (!Array.isArray(parsedList)) {
            streamDeck.logger.error('Unexpected plist structure, expected an array of groups');
            return [];
        }

        const groups: MacroGroup[] = [];

        for (const group of parsedList) {
            const groupName = typeof group.name === 'string' ? group.name : 'Unnamed Group';
            const macrosArray = Array.isArray(group.macros) ? group.macros : [];

            const macros: Macro[] = macrosArray.map((macro: any) => ({
                name: typeof macro.name === 'string' ? macro.name : 'Unnamed Macro',
                uid: typeof macro.uid === 'string' ? macro.uid : 'MISSING UUID???',
                modified:
                    typeof macro.modified === 'number'
                        ? macro.modified
                        : Math.floor(Date.now() / 1000)
            }));

            groups.push({
                name: groupName,
                macros: macros
            });
        }

        if (streamDeck.logger.level >= LogLevel.TRACE) {
            streamDeck.logger.trace(`Parsed ${groups.length} groups, total macros: ${groups.reduce((c, g) => c + g.macros.length, 0)}`);
        }
        return groups;
    }

    static async executeMacro(macro_uuid: string, parameter?: string): Promise<void> {
        try {
            // * docs: 
            // https://wiki.keyboardmaestro.com/manual/Scripting#Controlling_Keyboard_Maestro_Engine_via_Scripting
            // get/set variables: https://wiki.keyboardmaestro.com/AppleScript

            // Build the AppleScript. JSON.stringify produces a string that is also a valid
            // AppleScript string literal (it escapes ", \, \n, \t, etc.), so parameters with
            // quotes/backslashes/etc. round-trip safely. The whole script is then passed as a
            // single argv element via execFile -- NO shell, so no shell quoting to get wrong.
            // (The old hand-rolled bash single-quote + \" escaping broke on any ' or lone \.)
            // See scripts/test-km-param.mjs for the test harness.
            let script = `tell application "Keyboard Maestro Engine" to do script ${JSON.stringify(macro_uuid)}`;

            if (parameter) {
                script += ` with parameter ${JSON.stringify(parameter)}`;
            }

            const { stdout, stderr } = await execFileAsync('osascript', ['-e', script]);
            if (stderr) {
                streamDeck.logger.error('Error executing macro:', stderr);
                return
            }

        } catch (error: any) {
            streamDeck.logger.error('Failed to execute macro:', error.message);
        }
    }
}
