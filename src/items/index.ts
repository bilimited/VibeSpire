export { ItemCategory, SlotType, ItemUseTiming, ItemDefinition } from './definitions';
export type { ItemDefinitionParams, ConsumableEffectDef, ConsumableEffectType } from './definitions';
export { ItemInstance, EquippableItemInstance, generateUid, resetUidCounter } from './instance';
export {
  createEmptyInventory,
  getEquippedItems,
  getAllItemSlots,
  findFreeItemSlot,
  findItemIndex,
  isInventoryFull,
  findItemByUid,
  findEquippedByUid,
  findItemsByCategory,
  getConsumables,
  getSlotItem,
  setSlotItem,
  clearSlotItem,
  findFreeEquipSlot,
  totalItemSlots,
  totalEquipSlots,
} from './inventory_slots';
export type { InventorySlots } from './inventory_slots';
export { ItemRegistry } from './registry';
export { EquipmentPower } from './equipment_power';
export { UseItemAction } from './actions';
