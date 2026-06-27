import { Container } from 'pixi.js';
import type { MapNode } from '../../../map/types';
import { createMapNodeGraphic, type MapNodeVisualState } from './MapNodeRenderer';

/**
 * Interactive wrapper for a map node graphic.
 * Adds hover feedback and click handling.
 */
export class MapNodeContainer extends Container {
  readonly node: MapNode;
  private graphic: Container | null = null;
  private state: MapNodeVisualState;
  private _hovered = false;

  onClick: ((nodeId: string) => void) | null = null;

  constructor(node: MapNode, state: MapNodeVisualState) {
    super();
    this.node = node;
    this.state = state;

    this.eventMode = 'static';
    this.updateCursor();

    this.on('pointerover', () => {
      this._hovered = true;
      this.rebuildGraphic();
    });
    this.on('pointerout', () => {
      this._hovered = false;
      this.rebuildGraphic();
    });
    this.on('pointerdown', (e) => {
      e.stopPropagation();
      if (this.onClick) this.onClick(this.node.id);
    });

    this.rebuildGraphic();
  }

  /** Update visual state and rebuild. */
  setState(state: MapNodeVisualState): void {
    this.state = state;
    this.updateCursor();
    this.rebuildGraphic();
  }

  private updateCursor(): void {
    const clickable = this.state.isCurrent || this.state.isNeighbor;
    this.cursor = clickable ? 'pointer' : 'default';
  }

  private rebuildGraphic(): void {
    if (this.graphic) {
      this.removeChild(this.graphic);
    }
    const state: MapNodeVisualState = { ...this.state, isHovered: this._hovered };
    this.graphic = createMapNodeGraphic(this.node, state);
    this.addChild(this.graphic);
  }
}
