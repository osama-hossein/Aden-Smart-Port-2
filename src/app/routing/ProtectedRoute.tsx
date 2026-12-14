import type { ReactNode } from 'react';
import { useAuth } from '../../app/providers/AuthProvider';
import { AccessDeniedView } from '../../components/common/AccessDeniedView';
import { LoadingScreen } from '../../components/common/LoadingScreen';
import type { RouteAccessRequirement } from '../../lib/rbac/permissions';

interface ProtectedRouteProps {
  access?: RouteAccessRequirement;
  children: ReactNode;
}

export function ProtectedRoute({ access, children }: ProtectedRouteProps) {
  const { isLoading, canAccess } = useAuth();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (!canAccess(access)) {
    return <AccessDeniedView requirement={access} />;
  }

  return <>{children}</>;
}
