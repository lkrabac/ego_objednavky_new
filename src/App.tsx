import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import PendingApproval from "@/pages/PendingApproval";
import DealerDashboard from "@/pages/DealerDashboard";
import CreateOrder from "@/pages/CreateOrder";
import DealerOrderDetail from "@/pages/DealerOrderDetail";
import EditOrder from "@/pages/EditOrder";
import DealerAddresses from "@/pages/DealerAddresses";
import AdminDashboard from "@/pages/admin/AdminDashboard";
import AdminOrderDetail from "@/pages/admin/AdminOrderDetail";
import DealerManagement from "@/pages/admin/DealerManagement";
import ProductManagement from "@/pages/admin/ProductManagement";
import NotFound from "@/pages/NotFound";
import SbomDealerDashboard from "@/pages/sbom/SbomDealerDashboard";
import SbomCreateOrder from "@/pages/sbom/SbomCreateOrder";
import SbomDealerOrderDetail from "@/pages/sbom/SbomDealerOrderDetail";
import SbomAdminDashboard from "@/pages/admin/sbom/SbomAdminDashboard";
import SbomAdminOrderDetail from "@/pages/admin/sbom/SbomAdminOrderDetail";
import SbomCategoryManagement from "@/pages/admin/sbom/SbomCategoryManagement";
import SbomDocumentDetail from "@/pages/admin/sbom/SbomDocumentDetail";

const queryClient = new QueryClient();

function RootRedirect() {
  const { user, role, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={role === "admin" ? "/admin" : "/dealer"} replace />;
}

// App component
const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/pending-approval" element={<PendingApproval />} />

            {/* Dealer routes */}
            <Route path="/dealer" element={<ProtectedRoute requiredRole="dealer"><DealerDashboard /></ProtectedRoute>} />
            <Route path="/dealer/orders/new" element={<ProtectedRoute requiredRole="dealer"><CreateOrder /></ProtectedRoute>} />
            <Route path="/dealer/orders/:id" element={<ProtectedRoute requiredRole="dealer"><DealerOrderDetail /></ProtectedRoute>} />
            <Route path="/dealer/orders/:id/edit" element={<ProtectedRoute requiredRole="dealer"><EditOrder /></ProtectedRoute>} />
            <Route path="/dealer/addresses" element={<ProtectedRoute requiredRole="dealer"><DealerAddresses /></ProtectedRoute>} />

            {/* Dealer SBOM routes */}
            <Route path="/dealer/sbom" element={<ProtectedRoute requiredRole="dealer"><SbomDealerDashboard /></ProtectedRoute>} />
            <Route path="/dealer/sbom/orders/new" element={<ProtectedRoute requiredRole="dealer"><SbomCreateOrder /></ProtectedRoute>} />
            <Route path="/dealer/sbom/orders/:id" element={<ProtectedRoute requiredRole="dealer"><SbomDealerOrderDetail /></ProtectedRoute>} />

            {/* Admin routes */}
            <Route path="/admin" element={<ProtectedRoute requiredRole="admin"><AdminDashboard /></ProtectedRoute>} />
            <Route path="/admin/orders/:id" element={<ProtectedRoute requiredRole="admin"><AdminOrderDetail /></ProtectedRoute>} />
            <Route path="/admin/dealers" element={<ProtectedRoute requiredRole="admin"><DealerManagement /></ProtectedRoute>} />
            <Route path="/admin/products" element={<ProtectedRoute requiredRole="admin"><ProductManagement /></ProtectedRoute>} />

            {/* Admin SBOM routes */}
            <Route path="/admin/sbom" element={<ProtectedRoute requiredRole="admin"><SbomAdminDashboard /></ProtectedRoute>} />
            <Route path="/admin/sbom/orders/:id" element={<ProtectedRoute requiredRole="admin"><SbomAdminOrderDetail /></ProtectedRoute>} />
            <Route path="/admin/sbom/categories" element={<ProtectedRoute requiredRole="admin"><SbomCategoryManagement /></ProtectedRoute>} />
            <Route path="/admin/sbom/documents/:id" element={<ProtectedRoute requiredRole="admin"><SbomDocumentDetail /></ProtectedRoute>} />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
