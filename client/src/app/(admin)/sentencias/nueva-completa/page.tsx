'use client';

import { PageHeader } from '@/components/ui/PageHeader';
import { SentenciaWizard } from '@/components/sentencias/SentenciaWizard';
import { useAuth } from '@/hooks/use-auth';

export default function NuevaSentenciaCompletaPage() {
  const { user } = useAuth();
  return (
    <div>
      <PageHeader
        title="Nueva sentencia completa"
        description={user?.rol.nombre === 'JURISPRUDENCIA'
          ? 'Cargá los datos, los sumarios y la reseña. Podés guardar un borrador o publicar la sentencia.'
          : 'Formulario por pasos para cargar datos, PDF, sumarios, reseña, referencias y publicación.'}
      />
      <SentenciaWizard key={user?.rol.nombre} />
    </div>
  );
}
