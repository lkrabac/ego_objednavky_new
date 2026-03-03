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

            {/* Admin routes */}
            <Route path="/admin" element={<ProtectedRoute requiredRole="admin"><AdminDashboard /></ProtectedRoute>} />
            <Route path="/admin/orders/:id" element={<ProtectedRoute requiredRole="admin"><AdminOrderDetail /></ProtectedRoute>} />
            <Route path="/admin/dealers" element={<ProtectedRoute requiredRole="admin"><DealerManagement /></ProtectedRoute>} />
            <Route path="/admin/products" element={<ProtectedRoute requiredRole="admin"><ProductManagement /></ProtectedRoute>} />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
