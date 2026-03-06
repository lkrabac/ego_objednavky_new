import {
  LayoutDashboard,
  ShoppingCart,
  Users,
  Package,
  LogOut,
  MapPin,
  Wrench,
  FolderOpen,
} from "lucide-react";
import logo from "@/assets/logo-white.svg";
import { NavLink } from "@/components/NavLink";
import { DISCOUNT_GROUP_LABELS } from "@/lib/constants";
import { useAuth } from "@/contexts/AuthContext";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";

const dealerOrderItems = [
  { title: "Dashboard", url: "/dealer", icon: LayoutDashboard },
  { title: "Nová objednávka", url: "/dealer/orders/new", icon: ShoppingCart },
  { title: "Dodacie miesta", url: "/dealer/addresses", icon: MapPin },
];

const dealerSbomItems = [
  { title: "SBOM prehľad", url: "/dealer/sbom", icon: Wrench },
  { title: "Nová SBOM obj.", url: "/dealer/sbom/orders/new", icon: ShoppingCart },
];

const adminOrderItems = [
  { title: "Objednávky", url: "/admin", icon: ShoppingCart },
  { title: "Dealeri", url: "/admin/dealers", icon: Users },
  { title: "Produkty", url: "/admin/products", icon: Package },
];

const adminSbomItems = [
  { title: "SBOM objednávky", url: "/admin/sbom", icon: Wrench },
  { title: "SBOM kategórie", url: "/admin/sbom/categories", icon: FolderOpen },
];

export function AppSidebar() {
  const { role, profile, signOut } = useAuth();
  const { state } = useSidebar();
  const collapsed = state === "collapsed";

  const orderItems = role === "admin" ? adminOrderItems : dealerOrderItems;
  const sbomItems = role === "admin" ? adminSbomItems : dealerSbomItems;

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border p-4">
        <div className="flex items-center gap-2">
          <img src={logo} alt="EGO Power+" className="h-6 shrink-0" />
        </div>
        {!collapsed && profile && (
          <p className="mt-1 text-xs text-sidebar-foreground/60 truncate">
            {profile.company_name || "—"}
            {role === "dealer" && ` · ${DISCOUNT_GROUP_LABELS[profile.discount_group as keyof typeof DISCOUNT_GROUP_LABELS] || profile.discount_group}`}
          </p>
        )}
      </SidebarHeader>

      <SidebarContent>
        {/* Bežné objednávky */}
        <SidebarGroup>
          <SidebarGroupLabel>
            {role === "admin" ? "Administrácia" : "Objednávky"}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {orderItems.map((item) => (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.url}
                      end
                      className="hover:bg-sidebar-accent/50"
                      activeClassName="bg-sidebar-accent text-sidebar-primary font-medium"
                    >
                      <item.icon className="mr-2 h-4 w-4" />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* SBOM Náhradné diely */}
        <SidebarGroup>
          <SidebarGroupLabel>Náhradné diely (SBOM)</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {sbomItems.map((item) => (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.url}
                      end
                      className="hover:bg-sidebar-accent/50"
                      activeClassName="bg-sidebar-accent text-sidebar-primary font-medium"
                    >
                      <item.icon className="mr-2 h-4 w-4" />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        <Button
          variant="ghost"
          size={collapsed ? "icon" : "default"}
          className="w-full justify-start text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent"
          onClick={signOut}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span className="ml-2">Odhlásiť sa</span>}
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}
