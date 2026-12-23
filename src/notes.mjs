import {ID} from './core.mjs';

/** O diário precisa de um título; a primeira linha da nota serve, sem mais um campo para preencher. */
export function noteTitle(text) {
  const line = String(text ?? '').trim().split('\n')[0].trim();
  return line.length > 60 ? `${line.slice(0, 59)}…` : line;
}

export function createNotesApp({getApi, report}) {
  const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;
  return class NotesApp extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {id: `${ID}-notes`, classes: ['qe-app', 'qe-notes-app'], window: {title: 'Notas da área', resizable: true}, position: {width: 360, height: 'auto'}};
    static PARTS = {body: {template: `modules/${ID}/templates/notes.hbs`}};
    hexId = null; drafts = new Map(); date = {year: 0, cycle: 1, day: 1}; shown = '';
    show(id) {this.hexId = id; return this.render({force: true});}
    get draft() {return this.drafts.get(this.hexId) ?? {text: '', visibility: 'private'};}
    data() {
      const api = getApi(), hex = api.getHex(this.hexId), campaign = api.getCampaignContext(), isGM = game.user.isGM;
      const open = hex.active && hex.state === 'explored';
      return {hex: {id: hex.id, code: hex.shortCode, name: hex.name}, open, notes: open || isGM ? api.listNotes(hex.id) : [],
        canWrite: open && (isGM || campaign.location?.id === hex.id), needsDate: !campaign.canCreateNote};
    }
    async _prepareContext() {
      const data = this.data(); this.shown = JSON.stringify(data);
      return {...data, draft: this.draft, isPublic: this.draft.visibility === 'public', date: this.date};
    }
    /** Redesenha só quando algo desta área mudou, para não atrapalhar quem está escrevendo. */
    sync() {
      if (!this.rendered || !this.hexId) return;
      try {if (JSON.stringify(this.data()) !== this.shown) this.render({force: true});} catch {this.close();}
    }
    _onRender(context, options) {
      super._onRender(context, options);
      const root = this.element, form = root.querySelector('[data-note-form]'), id = this.hexId;
      root.querySelectorAll('[data-note]').forEach(b => b.addEventListener('click', () => report(() => getApi().openNote(b.dataset.note))));
      if (!form) return;
      const field = name => form.querySelector(`[name="${name}"]`);
      const keep = () => {
        this.drafts.set(id, {text: field('text').value, visibility: field('visibility').value});
        if (context.needsDate) this.date = {year: Number(field('year').value), cycle: Number(field('cycle').value), day: Number(field('day').value)};
      };
      form.addEventListener('input', keep); form.addEventListener('change', keep);
      form.addEventListener('submit', event => {
        event.preventDefault(); keep();
        const {text, visibility} = this.draft, button = form.querySelector('[type="submit"]');
        if (!text.trim() || button.disabled) return;
        button.disabled = true;
        report(async () => {
          try {
            await getApi().createNote({hexId: id, title: noteTitle(text), description: text.trim(), visibility, skyfallDate: context.needsDate ? this.date : undefined});
            this.drafts.delete(id); ui.notifications.info('Nota salva.');
            if (this.hexId === id) this.render({force: true});
          } finally {button.disabled = false;}
        });
      });
    }
  };
}
