"use client";

import { useSyncExternalStore } from "react";

export type MerittoSlot = "inline" | "modal" | "drawer";

let activeSlot: MerittoSlot = "inline";
let isModalOpen = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

export const merittoStore = {
  getSlot: () => activeSlot,
  isOpen: () => isModalOpen,
  openModal: () => {
    isModalOpen = true;
    activeSlot = "modal";
    notify();
  },
  closeModal: () => {
    isModalOpen = false;
    activeSlot = "inline";
    notify();
  },
  // Backwards compatibility aliases for existing code
  openDrawer: () => {
    merittoStore.openModal();
  },
  closeDrawer: () => {
    merittoStore.closeModal();
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function useMerittoStore() {
  const isModalOpen = useSyncExternalStore(
    merittoStore.subscribe,
    merittoStore.isOpen,
    () => false
  );
  const activeSlot = useSyncExternalStore(
    merittoStore.subscribe,
    merittoStore.getSlot,
    () => "inline"
  );

  return {
    isModalOpen,
    isDrawerOpen: isModalOpen, // Backwards compatibility alias
    activeSlot,
    openModal: merittoStore.openModal,
    closeModal: merittoStore.closeModal,
    openDrawer: merittoStore.openModal, // Backwards compatibility alias
    closeDrawer: merittoStore.closeModal, // Backwards compatibility alias
  };
}
