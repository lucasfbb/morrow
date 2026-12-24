// What an assistant can do in the notes, one table for both ways in: the MCP server (server.js, for
// Claude) and the floating button's agent (src/integrations/agent.js, for the ChatGPT plan).
// run(vault, input): the vault already knows which areas are open to that assistant.
import { z } from 'zod';

const area = z.string().describe('Area name, as in list_areas');
const notePath = z.string().describe('Note path, as returned by the other tools (relative to the notes folder)');

// kind: read, add (only adds) or edit (replaces something)
export const TOOLS = [
  { name: 'list_areas', title: 'List areas', kind: 'read', description: 'Areas (clients) shared with you and whether you can write in each.', input: {}, run: vault => vault.listAreas() },
  { name: 'area_overview', title: 'Area overview', kind: 'read', description: 'Everything going on in one area: late and upcoming reminders, open tasks, recent notes, last meetings.', input: { area }, run: (vault, i) => vault.overview(i.area) },
  {
    name: 'list_notes', title: 'List notes', kind: 'read', description: 'Notes of one area (or of all shared areas), most recently changed first. kind "meetings" lists meeting notes only.',
    input: { area: area.optional(), kind: z.enum(['notes', 'meetings']).optional(), limit: z.number().int().min(1).max(300).optional() }, run: (vault, i) => vault.listNotes(i),
  },
  { name: 'search_notes', title: 'Search notes', kind: 'read', description: 'Text search in the notes (ignores case and accents).', input: { query: z.string(), area: area.optional() }, run: (vault, i) => vault.search(i) },
  {
    name: 'read_note', title: 'Read note', kind: 'read', description: 'The text of a note. Long notes come in pages: pass next_offset as offset.',
    input: { path: notePath, offset: z.number().int().min(0).optional() }, run: (vault, i) => vault.readNote(i.path, i.offset || 0),
  },
  {
    name: 'list_tasks', title: 'List tasks and reminders', kind: 'read', description: 'Open tasks (no date) and reminders (with date), in one area or in all shared areas.',
    input: { area: area.optional(), include_done: z.boolean().optional().describe('Also list completed reminders') }, run: (vault, i) => vault.listTasks(i),
  },
  {
    name: 'add_task', title: 'Add task', kind: 'add', description: "Adds a task without a date to the area's list, or to a note if path is given.",
    input: { area: area.optional().describe('Area name (required without path)'), text: z.string(), path: notePath.optional() }, run: (vault, i) => vault.addTask(i),
  },
  {
    name: 'add_reminder', title: 'Add reminder', kind: 'add', description: 'Adds a reminder with a date: Sunup notifies the person. Without time, it notifies at 09:00.',
    input: { area, text: z.string(), date: z.string().describe('YYYY-MM-DD'), time: z.string().optional().describe('HH:mm, 24 h'), repeat: z.enum(['daily', 'weekdays', 'weekly', 'monthly', 'yearly']).optional() },
    run: (vault, i) => vault.addReminder(i),
  },
  {
    name: 'complete_task', title: 'Complete task', kind: 'add', description: 'Marks an open task or reminder as done.',
    input: { path: notePath, line: z.string().describe('The "line" value from list_tasks or area_overview') }, run: (vault, i) => vault.completeTask(i),
  },
  {
    name: 'create_note', title: 'Create note', kind: 'add', description: 'Creates a new Markdown note in an area. Fails if it exists already.',
    input: { area, title: z.string(), content: z.string().describe('Markdown'), folder: z.string().optional().describe('Folder inside the area') }, run: (vault, i) => vault.createNote(i),
  },
  {
    name: 'append_to_note', title: 'Append to note', kind: 'add', description: 'Adds text to the end of a note, or to the end of one of its sections (created if missing).',
    input: { path: notePath, text: z.string().describe('Markdown'), heading: z.string().optional() }, run: (vault, i) => vault.appendToNote(i),
  },
  {
    name: 'add_to_daily', title: 'Add to daily note', kind: 'add', description: "Adds text to today's daily note of an area (created if missing).",
    input: { area, text: z.string().describe('Markdown') }, run: (vault, i) => vault.addToDaily(i),
  },
  {
    name: 'edit_note', title: 'Edit note', kind: 'edit', description: 'Replaces one exact piece of a note. old_text must appear exactly once. Also used to change a task or reminder line, keeping the "(@YYYY-MM-DD HH:mm)" format.',
    input: { path: notePath, old_text: z.string(), new_text: z.string() }, run: (vault, i) => vault.editNote(i),
  },
  {
    name: 'list_artifacts', title: 'List artifacts', kind: 'read', only: 'mcp', description: 'Pages, diagrams and images kept in the shared areas (usually in <area>/Artefatos/), most recently changed first.',
    input: { area: area.optional(), limit: z.number().int().min(1).max(200).optional() }, run: (vault, i) => vault.listArtifacts(i),
  },
  {
    name: 'save_artifact', title: 'Save artifact', kind: 'edit', only: 'mcp', description: 'Saves a self-contained HTML page (or an SVG) that you made into the area, in its Artefatos folder. Sunup lists it and shows it in its viewer. Inline the CSS and JS; libraries from a CDN (https) work. Fails if the title exists, unless replace is true. Returns note_link, a Markdown link that opens it from a note.',
    input: { area, title: z.string(), content: z.string().describe('The whole HTML document, or the SVG'), kind: z.enum(['html', 'svg']).optional().describe('Default html'), replace: z.boolean().optional().describe('Overwrite an artifact with the same title'), folder: z.string().optional().describe('A folder inside Artefatos to group it, usually the task key (PAY-123). One plain name, not a path'), date: z.string().optional().describe('ISO date of the original, only when importing an artifact made earlier') },
    run: (vault, i) => vault.saveArtifact(i),
  },
];
