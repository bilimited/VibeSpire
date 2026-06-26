/**
 * 物品栏槽位接口与辅助函数
 *
 * 槽位布局:
 *   weapon:      EquippableItemInstance | null   (1 武器栏)
 *   equipment:   EquippableItemInstance | null   (1 装备栏)
 *   accessories: [EquippableItemInstance|null × 2] (2 饰品栏)
 *   items:       [ItemInstance|null × 4]           (4 物品栏)
 */

import type { ItemInstance, EquippableItemInstance } from './instance';
import { ItemCategory, SlotType } from './definitions';

/** 物品栏槽位集合 */
export interface InventorySlots {
  weapon: EquippableItemInstance | null;
  equipment: EquippableItemInstance | null;
  accessories: [EquippableItemInstance | null, EquippableItemInstance | null];
  items: [ItemInstance | null, ItemInstance | null, ItemInstance | null, ItemInstance | null];
}

/** 创建空物品栏 */
export function createEmptyInventory(): InventorySlots {
  return {
    weapon: null,
    equipment: null,
    accessories: [null, null],
    items: [null, null, null, null],
  };
}

/** 获取所有已装备的物品列表 */
export function getEquippedItems(inv: InventorySlots): EquippableItemInstance[] {
  const result: EquippableItemInstance[] = [];
  if (inv.weapon) result.push(inv.weapon);
  if (inv.equipment) result.push(inv.equipment);
  for (const acc of inv.accessories) {
    if (acc) result.push(acc);
  }
  return result;
}

/** 获取所有物品栏中的物品（含 null） */
export function getAllItemSlots(inv: InventorySlots): (ItemInstance | null)[] {
  return [...inv.items];
}

/** 查找物品栏中第一个空闲槽位的索引，无空闲则返回 -1 */
export function findFreeItemSlot(inv: InventorySlots): number {
  return inv.items.findIndex((slot) => slot === null);
}

/** 查找物品栏中指定物品的索引，未找到则返回 -1 */
export function findItemIndex(inv: InventorySlots, uid: string): number {
  return inv.items.findIndex((slot) => slot !== null && slot.uid === uid);
}

/** 物品栏是否已满 */
export function isInventoryFull(inv: InventorySlots): boolean {
  return inv.items.every((slot) => slot !== null);
}

/** 通过 uid 在物品栏中查找物品 */
export function findItemByUid(inv: InventorySlots, uid: string): ItemInstance | null {
  for (const slot of inv.items) {
    if (slot && slot.uid === uid) return slot;
  }
  // 也搜索装备栏
  if (inv.weapon && inv.weapon.uid === uid) return inv.weapon;
  if (inv.equipment && inv.equipment.uid === uid) return inv.equipment;
  for (const acc of inv.accessories) {
    if (acc && acc.uid === uid) return acc;
  }
  return null;
}

/** 通过 uid 在装备栏中查找物品 */
export function findEquippedByUid(inv: InventorySlots, uid: string): EquippableItemInstance | null {
  if (inv.weapon && inv.weapon.uid === uid) return inv.weapon;
  if (inv.equipment && inv.equipment.uid === uid) return inv.equipment;
  for (const acc of inv.accessories) {
    if (acc && acc.uid === uid) return acc;
  }
  return null;
}

/** 查找指定品类的物品在物品栏中的索引 */
export function findItemsByCategory(
  inv: InventorySlots,
  category: ItemCategory,
): { item: ItemInstance; index: number }[] {
  const result: { item: ItemInstance; index: number }[] = [];
  for (let i = 0; i < inv.items.length; i++) {
    const item = inv.items[i];
    if (item && item.definition.category === category) {
      result.push({ item, index: i });
    }
  }
  return result;
}

/** 获取物品栏中所有消耗品 */
export function getConsumables(inv: InventorySlots): { item: ItemInstance; index: number }[] {
  return findItemsByCategory(inv, ItemCategory.CONSUMABLE);
}

/** 根据 SlotType 获取对应槽位的物品 */
export function getSlotItem(
  inv: InventorySlots,
  slotType: SlotType,
): EquippableItemInstance | null {
  switch (slotType) {
    case SlotType.WEAPON: return inv.weapon;
    case SlotType.EQUIPMENT: return inv.equipment;
    case SlotType.ACCESSORY_1: return inv.accessories[0];
    case SlotType.ACCESSORY_2: return inv.accessories[1];
    default: return null;
  }
}

/** 根据 SlotType 设置对应槽位的物品 */
export function setSlotItem(
  inv: InventorySlots,
  slotType: SlotType,
  item: EquippableItemInstance | null,
): void {
  switch (slotType) {
    case SlotType.WEAPON:
      inv.weapon = item;
      if (item) {
        item.equippedSlot = SlotType.WEAPON;
        item.isEquipped = true;
      }
      break;
    case SlotType.EQUIPMENT:
      inv.equipment = item;
      if (item) {
        item.equippedSlot = SlotType.EQUIPMENT;
        item.isEquipped = true;
      }
      break;
    case SlotType.ACCESSORY_1:
      inv.accessories[0] = item;
      if (item) {
        item.equippedSlot = SlotType.ACCESSORY_1;
        item.isEquipped = true;
      }
      break;
    case SlotType.ACCESSORY_2:
      inv.accessories[1] = item;
      if (item) {
        item.equippedSlot = SlotType.ACCESSORY_2;
        item.isEquipped = true;
      }
      break;
  }
}

/** 清空指定槽位的物品（保留物品引用，仅清除槽位关联） */
export function clearSlotItem(inv: InventorySlots, slotType: SlotType): EquippableItemInstance | null {
  let item: EquippableItemInstance | null = null;
  switch (slotType) {
    case SlotType.WEAPON:
      item = inv.weapon;
      inv.weapon = null;
      break;
    case SlotType.EQUIPMENT:
      item = inv.equipment;
      inv.equipment = null;
      break;
    case SlotType.ACCESSORY_1:
      item = inv.accessories[0];
      inv.accessories[0] = null;
      break;
    case SlotType.ACCESSORY_2:
      item = inv.accessories[1];
      inv.accessories[1] = null;
      break;
  }
  if (item) {
    item.isEquipped = false;
    item.equippedSlot = null;
  }
  return item;
}

/** 查找指定品类可用且空闲的装备槽位 */
export function findFreeEquipSlot(
  inv: InventorySlots,
  category: ItemCategory,
): SlotType | null {
  switch (category) {
    case ItemCategory.WEAPON:
      return inv.weapon === null ? SlotType.WEAPON : null;
    case ItemCategory.EQUIPMENT:
      return inv.equipment === null ? SlotType.EQUIPMENT : null;
    case ItemCategory.ACCESSORY:
      if (inv.accessories[0] === null) return SlotType.ACCESSORY_1;
      if (inv.accessories[1] === null) return SlotType.ACCESSORY_2;
      return null;
    default:
      return null;
  }
}

/** 物品栏总数（含 null） */
export function totalItemSlots(): number {
  return 4;
}

/** 装备栏总数 */
export function totalEquipSlots(): number {
  return 4; // weapon + equipment + 2 accessories
}
