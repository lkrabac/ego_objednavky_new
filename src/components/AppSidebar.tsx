import {
  LayoutDashboard,
  ShoppingCart,
  Users,
  Package,
  LogOut,
  Leaf,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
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

const dealerItems = [
  { title: "Dashboard", url: "/dealer", icon: LayoutDashboard },
  { title: "Nová objednávka", url: "/dealer/orders/new", icon: ShoppingCart },
];

const adminItems = [
  { title: "Objednávky", url: "/admin", icon: ShoppingCart },
  { title: "Dealeri", url: "/admin/dealers", icon: Users },
  { title: "Produkty", url: "/admin/products", icon: Package },
];

export function AppSidebar() {
  const { role, profile, signOut } = useAuth();
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const items = role === "admin" ? adminItems : dealerItems;

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border p-4">
        <div className="flex items-center gap-2">
          <Leaf className="h-6 w-6 text-sidebar-primary shrink-0" />
          {!collapsed && (
            <span className="font-bold text-sidebar-primary-foreground text-lg tracking-tight">
              EGO Power+
            </span>
          )}
        </div>
        {!collapsed && profile && (
          <p className="mt-1 text-xs text-sidebar-foreground/60 truncate">
            {profile.company_name || "—"}
            {role === "dealer" && ` · ${profile.discount_group}`}
          </p>
        )}
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>
            {role === "admin" ? "Administrácia" : "Dealer"}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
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
