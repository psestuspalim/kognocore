import { Button } from '@/components/ui/button';
import { Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';

// Single entry point to the admin area. The sections themselves live in the
// dashboard sidebar, so they are not repeated here.
export default function AdminMenu() {
  return (
    <Button asChild aria-label="Ir al panel de administración" variant="outline" size="sm" className="min-h-11 gap-2 border-primary/30 text-primary hover:bg-primary/5">
      <Link to={createPageUrl('AdminHome')}>
        <Shield className="w-4 h-4" />
        <span>Administrar</span>
      </Link>
    </Button>
  );
}
