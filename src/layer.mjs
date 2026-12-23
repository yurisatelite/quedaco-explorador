import {ID, STATES, enumerateHexes, readConfig, readHex, assertGeometry, hexId, showsLabel} from './core.mjs';

const ACCENT = 0x67e8f9, CLICK_TOLERANCE = 8;
const localPoint = event => {const {x, y} = event.getLocalPosition(canvas.stage); return {x, y};};
const hasModifier = event => ['shiftKey', 'ctrlKey', 'metaKey'].some(key => event[key] || event.nativeEvent?.[key]);

export function createExplorerLayer({getApi, getSelection, getSelections = () => [getSelection()], open, openNotes = () => {}, openOpacity = () => {}, report}) {
  return class ExplorerLayer extends foundry.canvas.layers.InteractionLayer {
    static get layerOptions() { return {...super.layerOptions, name: ID, zIndex: 950}; }
    get hookName() { return 'QuedacoExplorerLayer'; }
    static prepareSceneControls() {
      const isGM = game.user.isGM;
      const tool = (name, title, icon, order, visible = isGM) => ({name, title, icon, order, visible});
      return {name: ID, title: 'QUEDAÇO - Explorador', icon: 'fa-solid fa-compass', layer: ID, order: 11, activeTool: 'toggle',
        onChange: (event, active) => {if (active) canvas[ID].activate();},
        tools: {
          toggle: tool('toggle', isGM ? 'Direito libera, esquerdo bloqueia, número abre as notas (Shift seleciona)' : 'Clique no número de uma área para ler as notas', 'fa-solid fa-computer-mouse', 0, true),
          explored: tool('explored', 'Pincel: liberar', 'fa-solid fa-eye', 1),
          partial: tool('partial', 'Pincel: revelar parcialmente', 'fa-solid fa-circle-half-stroke', 2),
          hidden: tool('hidden', 'Pincel: bloquear', 'fa-solid fa-eye-slash', 3),
          opacity: {...tool('opacity', 'Opacidade da cobertura para a Mestra', 'fa-solid fa-sliders', 4), button: true, onChange: () => openOpacity()},
          panel: {...tool('panel', 'Ficha completa', 'fa-solid fa-file-lines', 5), button: true, onChange: () => open()}
        }};
    }
    async _draw(options) {
      await super._draw(options);
      this.display = this.addChild(new PIXI.Container());
      this.display.eventMode = 'none';
      this.highlight = this.addChild(new PIXI.Graphics());
      this.highlight.eventMode = 'none';
      this.paint = new Set(); this.cells = new Map(); this.badges = [];
      this.onPointerMove = event => this.hover(this.active ? localPoint(event) : null);
      canvas.stage.on('pointermove', this.onPointerMove);
      this.refresh();
    }
    async _tearDown(options) {
      this.cancelRight?.();
      canvas.stage.off('pointermove', this.onPointerMove);
      this.display = this.highlight = null;
      return super._tearDown(options);
    }
    _deactivate() {super._deactivate?.(); this.cancelRight?.(); this.clearPaint();}
    refresh() {
      if (!this.display) return;
      this.display.mask = null;
      for (const child of this.display.removeChildren()) child.destroy({children: true});
      this.cells = new Map(); this.badges = [];
      const scene = canvas.scene;
      if (!scene || !readConfig(scene).enabled) return;
      try {
        assertGeometry(scene);
        const cells = enumerateHexes(scene), config = readConfig(scene), isGM = game.user.isGM, gmOpacity = this.previewOpacity ?? config.gmOpacity;
        const graphics = this.display.addChild(new PIXI.Graphics());
        const color = parseInt(config.color.slice(1), 16);
        const selections = new Set(getSelections()), labels = [];
        for (const cell of cells) {
          this.cells.set(cell.id, cell);
          const hex = readHex(scene, cell, game.user), selected = selections.has(cell.id);
          const inactive = !hex.active;
          const alpha = inactive ? (isGM ? gmOpacity : 1) : hex.state === 'explored' ? 0 : isGM ? (hex.state === 'partial' ? gmOpacity / 2 : gmOpacity) : hex.state === 'partial' ? 0.6 : 1;
          const outline = selected ? 0x67e8f9 : inactive ? 0x64748b : hex.state === 'explored' ? 0x65d6a5 : hex.state === 'partial' ? 0xf2c879 : 0x64748b;
          graphics.lineStyle(selected ? 3 : 1, outline, selected ? 1 : 0.35);
          graphics.beginFill(color, alpha);
          graphics.drawPolygon(cell.vertices.flatMap(p => [p.x, p.y])); graphics.endFill();
          if (showsLabel(hex, config.labelMode, selected, isGM)) labels.push({cell, hex});
        }
        for (const {cell, hex} of labels) this.drawBadge(cell, hex, config.labelMode === 'selected' && selections.size === 1 ? (hex.name || hex.label).slice(0, 24) : hex.shortCode);
        const r = scene.dimensions.sceneRect;
        const mask = this.display.addChild(new PIXI.Graphics()); mask.beginFill(0xffffff).drawRect(r.x, r.y, r.width, r.height).endFill();
        this.display.mask = mask;
      } catch (error) {
        // Invalidated geometry must never silently reveal the map to players.
        if (!game.user.isGM) {
          const r = scene.dimensions.sceneRect;
          this.display.addChild(new PIXI.Graphics()).beginFill(0x111827).drawRect(r.x, r.y, r.width, r.height).endFill();
        }
        console.error(`${ID}: cobertura indisponível`, error);
      }
    }
    /** Etiqueta na parte de baixo da área, para não disputar espaço com o token no centro. */
    drawBadge(cell, hex, content) {
      const size = canvas.scene.grid.size, fontSize = Math.max(10, Math.min(28, size * 0.16));
      const text = new PIXI.Text(content, {fontFamily: 'sans-serif', fontSize, fontWeight: '600', fill: '#edf1f6'});
      text.resolution = 3; // Continua nítido quando a Mestra aproxima o mapa.
      const x = cell.center.x, y = cell.center.y + size * 0.3, height = fontSize * 1.6;
      const width = Math.max(height, (text.width || content.length * fontSize * 0.6) + fontSize);
      const pill = this.display.addChild(new PIXI.Graphics());
      pill.lineStyle(1, 0x35cee9, 0.9); pill.beginFill(0x11151c, 0.88);
      pill.drawRoundedRect(x - width / 2, y - height / 2, width, height, height / 2); pill.endFill();
      this.display.addChild(text); text.anchor.set(0.5); text.position.set(x, y); text.eventMode = 'none';
      if (hex.state === 'explored') this.badges.push({id: cell.id, x, y, width, height});
    }
    /** Área sob o ponto, ou null fora do mapa e em áreas desativadas. */
    cellAt(point) {
      const scene = canvas.scene;
      if (!scene) return null;
      const cell = this.cells.get(hexId(scene.id, scene.grid.getOffset(point)));
      return cell?.active ? cell : null;
    }
    requireCell(point) {
      if (!canvas.scene || !readConfig(canvas.scene).enabled) throw Error('Ative a exploração desta cena na Ficha completa.');
      assertGeometry(canvas.scene);
      return this.cellAt(point);
    }
    badgeAt(point) {
      return this.badges.find(b => Math.abs(point.x - b.x) <= b.width / 2 && Math.abs(point.y - b.y) <= b.height / 2) ?? null;
    }
    setCell(point, state) {
      return report(async () => {
        const cell = this.requireCell(point);
        if (!cell) return;
        getApi().selectHex(cell.id);
        await getApi().setState(cell.id, state);
      });
    }
    _onClickLeft(event) {
      const point = localPoint(event), isGM = game.user.isGM, tool = ui.controls.tool.name;
      if (isGM && Object.hasOwn(STATES, tool)) return this.setCell(point, tool);
      if (isGM && hasModifier(event)) return report(() => {const cell = this.requireCell(point); if (cell) getApi().selectHex(cell.id, {additive: true});});
      const badge = this.badgeAt(point);
      if (badge) return report(() => openNotes(badge.id));
      if (isGM) return this.setCell(point, 'hidden');
      return report(() => {const cell = this.requireCell(point); if (cell) getApi().selectHex(cell.id);});
    }
    _onClickLeft2(event) { this._onClickLeft(event); }
    /** O direito também arrasta o mapa: com o botão ainda pressionado, só libera ao soltar sem ter arrastado. */
    _onClickRight(event) {
      if (!game.user.isGM) return;
      const point = localPoint(event);
      if (!((event.buttons ?? 0) & 2)) return this.setCell(point, 'explored');
      this.cancelRight?.();
      const start = {x: event.clientX, y: event.clientY}, controller = new AbortController(), options = {capture: true, signal: controller.signal};
      const moved = e => Math.hypot(e.clientX - start.x, e.clientY - start.y) > CLICK_TOLERANCE;
      this.cancelRight = () => {controller.abort(); this.cancelRight = null;};
      window.addEventListener('pointermove', e => {if (moved(e)) this.cancelRight?.();}, options);
      window.addEventListener('pointercancel', () => this.cancelRight?.(), options);
      window.addEventListener('pointerup', e => {
        if (e.button !== 2) return;
        this.cancelRight?.();
        if (!moved(e)) this.setCell(point, 'explored');
      }, options);
    }
    _onClickRight2(event) { this._onClickRight(event); }
    /** Destaca o que o clique vai atingir: a etiqueta das notas ou a área inteira. */
    hover(point) {
      if (!this.highlight) return;
      const brush = Object.hasOwn(STATES, ui.controls?.tool?.name ?? '');
      const badge = point && !brush ? this.badgeAt(point) : null, cell = point && !badge ? this.cellAt(point) : null;
      const key = badge ? `badge:${badge.id}` : cell && game.user.isGM ? cell.id : '';
      if (key === this.hoverKey && !this.paint.size) return;
      this.hoverKey = key; this.highlight.clear();
      for (const id of this.paint) this.outline(this.cells.get(id), 0.25);
      if (badge) {this.highlight.lineStyle(2, ACCENT, 1); this.highlight.drawRoundedRect(badge.x - badge.width / 2, badge.y - badge.height / 2, badge.width, badge.height, badge.height / 2);}
      else if (key) this.outline(cell, 0.12);
    }
    outline(cell, alpha) {
      this.highlight.lineStyle(3, ACCENT, 1); this.highlight.beginFill(ACCENT, alpha);
      this.highlight.drawPolygon(cell.vertices.flatMap(p => [p.x, p.y])); this.highlight.endFill();
    }
    _canDragLeftStart(user, event) {
      if (!game.user.isGM) return false;
      return Object.hasOwn(STATES, ui.controls.tool.name) || !!event && hasModifier(event);
    }
    _onDragLeftStart(event) {
      this.paint.clear(); this.paintState = ui.controls.tool.name;
      this.dragOrigin = event.interactionData.origin;
      if (Object.hasOwn(STATES, this.paintState)) this.addPaint(this.dragOrigin);
    }
    addPaint(point) {const cell = this.cellAt(point); if (cell) this.paint.add(cell.id);}
    _onDragLeftMove(event) {
      if (!Object.hasOwn(STATES, this.paintState)) return;
      this.addPaint(event.interactionData.destination); this.hover(event.interactionData.destination);
    }
    _onDragLeftDrop(event) {
      const end = event.interactionData.destination;
      if (!Object.hasOwn(STATES, this.paintState)) {
        const start = this.dragOrigin, between = (value, a, b) => value >= Math.min(a, b) && value <= Math.max(a, b);
        const ids = [...this.cells.values()].filter(c => c.active && between(c.center.x, start.x, end.x) && between(c.center.y, start.y, end.y)).map(c => c.id);
        return report(() => getApi().selectHexes(ids, {additive: true}));
      }
      this.addPaint(end);
      const ids = [...this.paint], state = this.paintState;
      this.clearPaint();
      return report(() => getApi().setStates(ids, state));
    }
    _onDragLeftCancel() {this.clearPaint();}
    clearPaint() {this.paint?.clear(); this.hoverKey = null; this.highlight?.clear();}
  };
}
