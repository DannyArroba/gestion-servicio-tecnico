import { Truck } from 'lucide-react';
import DocumentosPage from './DocumentosPage';

/** Notas de entrega: documento no tributario de entrega de mercadería. */
export default function NotasEntregaPage() {
  return (
    <DocumentosPage
      tipoFijo="NOTA_ENTREGA"
      titulo="Notas de Entrega"
      subtitulo="Comprobantes internos de entrega de mercadería (no tributarios)"
      icon={Truck}
    />
  );
}
