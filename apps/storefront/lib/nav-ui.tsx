"use client";

import * as React from "react";

export type DrawerView = "root" | "categories";

interface NavUi {
  drawerOpen: boolean;
  drawerView: DrawerView;
  openDrawer: (view?: DrawerView) => void;
  closeDrawer: () => void;
}

const NavUiContext = React.createContext<NavUi>({
  drawerOpen: false,
  drawerView: "root",
  openDrawer: () => {},
  closeDrawer: () => {},
});

/** The mobile drawer is opened from the header and from the bottom navigation, so its state lives above both. */
export function NavUiProvider({ children }: { children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [drawerView, setDrawerView] = React.useState<DrawerView>("root");
  const value = React.useMemo(
    () => ({
      drawerOpen,
      drawerView,
      openDrawer: (view: DrawerView = "root") => {
        setDrawerView(view);
        setDrawerOpen(true);
      },
      closeDrawer: () => setDrawerOpen(false),
    }),
    [drawerOpen, drawerView],
  );
  return <NavUiContext.Provider value={value}>{children}</NavUiContext.Provider>;
}

export const useNavUi = () => React.useContext(NavUiContext);
