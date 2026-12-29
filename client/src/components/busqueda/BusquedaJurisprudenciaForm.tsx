'use client';

import { useEffect, useId, useRef, useState } from 'react';
import consultaStyles from '@/components/consulta/consulta.module.css';
import sentenciaStyles from '@/components/sentencias/sentencias.module.css';
import { SearchHelpModal } from '@/components/consulta/SearchHelpModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ExportMenu } from '@/components/ui/ExportMenu';
import { Input } from '@/components/ui/Input';
import { SearchAutocomplete } from '@/components/ui/SearchAutocomplete';
import { SEARCH_QUERY_MAX_LENGTH } from '../../../../server/src/busqueda/search-query-constraints';
import { Select } from '@/components/ui/Select';
import { formatDateInput, maskDateInput, parseDateInput } from '@/lib/utils';
import type { BusquedaAvanzadaFilters, ConsultaPublicaFilters } from '@/types/busqueda';

export type BusquedaJurisprudenciaValores = BusquedaAvanzadaFilters & ConsultaPublicaFilters;

type Props = {
  modo: 'publico' | 'admin';
  valoresIniciales: BusquedaJurisprudenciaValores;
  onBuscar: (values: BusquedaJurisprudenciaValores) => void;
  onLimpiar?: () => void;
  onGuardarBusqueda?: () => void;
  onCopiarEnlace?: () => void;
  onExportar?: (format: string) => void | Promise<void>;
  onImprimir?: () => void;
  mostrarFiltrosInternos?: boolean;
  mostrarExportar?: boolean;
  mostrarGuardarBusqueda?: boolean;
  temas?: string[];
  salas?: string[];
  tiposFallo?: string[];
  tribunalesOrigen?: string[];
};

const pdfOptions = [
  { label: 'Todos', value: 'todos' },
  { label: 'Solo con PDF', value: 'conPdf' },
  { label: 'Solo sin PDF', value: 'sinPdf' },
];

const buscarEnOptions = [
  { label: 'Todo', value: 'todo' },
  { label: 'Sentencia', value: 'sentencia' },
  { label: 'Sumario', value: 'sumario' },
  { label: 'Reseña', value: 'resena' },
  { label: 'Referencias', value: 'referencias' },
];

export function BusquedaJurisprudenciaForm({
  modo,
  valoresIniciales,
  onBuscar,
  onLimpiar,
  onGuardarBusqueda,
  onCopiarEnlace,
  onExportar,
  onImprimir,
  mostrarFiltrosInternos = modo === 'admin',
  mostrarExportar = modo === 'admin',
  mostrarGuardarBusqueda = modo === 'admin',
  temas = [],
  salas = [],
  tiposFallo = [],
  tribunalesOrigen = [],
}: Props) {
  const [values, setValues] = useState<BusquedaJurisprudenciaValores>(valoresIniciales);
  const [dateDrafts, setDateDrafts] = useState({
    fechaDesde: formatDateInput(valoresIniciales.fechaDesde),
    fechaHasta: formatDateInput(valoresIniciales.fechaHasta),
  });
  const [dateError, setDateError] = useState('');
  const dateErrorId = useId();
  const invalidFrom = Boolean(dateDrafts.fechaDesde && !parseDateInput(dateDrafts.fechaDesde));
  const invalidTo = Boolean(dateDrafts.fechaHasta && !parseDateInput(dateDrafts.fechaHasta));
  const fromError = Boolean(dateError) && (invalidFrom || !invalidTo);
  const toError = Boolean(dateError) && (invalidTo || !invalidFrom);
  const advancedFilterKeys: Array<keyof BusquedaJurisprudenciaValores> = [
    'tema', 'sala', 'tipoFallo', 'fechaDesde', 'fechaHasta', 'expediente',
    'fraseExacta', 'excluir', 'tribunalOrigen', 'magistrados', 'caratula', 'actor',
    'demandado', 'objeto', 'numeroSentencia', 'numeroSumario', 'anio', 'pdf',
  ];
  const hasAdvancedFilters = advancedFilterKeys.some((key) => {
    const value = valoresIniciales[key];
    return key === 'pdf' ? Boolean(value && value !== 'todos') : Boolean(value);
  });
  const [showAdvanced, setShowAdvanced] = useState(modo === 'admin' || hasAdvancedFilters);
  const [showHelp, setShowHelp] = useState(false);
  const helpWasOpen = useRef(false);
  const publicMode = modo === 'publico';

  useEffect(() => {
    if (helpWasOpen.current && !showHelp) {
      Array.from(document.querySelectorAll<HTMLButtonElement>('[aria-controls="search-help-panel"]'))
        .find((button) => button.getClientRects().length > 0)
        ?.focus();
    }
    helpWasOpen.current = showHelp;
  }, [showHelp]);

  const secondaryActions = (
    <>
      {publicMode ? <Button variant="secondary" aria-expanded={showHelp} aria-controls="search-help-panel" onClick={() => setShowHelp((value) => !value)}>Consejos de búsqueda <span aria-hidden="true">{showHelp ? '▴' : '▾'}</span></Button> : null}
      {!publicMode && onImprimir ? <Button variant="secondary" onClick={onImprimir}>Imprimir</Button> : null}
      {mostrarGuardarBusqueda && onGuardarBusqueda ? <Button variant="secondary" onClick={onGuardarBusqueda}>Guardar búsqueda</Button> : null}
      {mostrarExportar && onExportar ? <ExportMenu onExport={onExportar} /> : null}
      {onLimpiar ? <Button variant="secondary" onClick={() => { setDateError(''); onLimpiar(); }}>Limpiar filtros</Button> : null}
    </>
  );

  const setField = (field: keyof BusquedaJurisprudenciaValores, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
  };

  const setDateDraft = (field: 'fechaDesde' | 'fechaHasta', value: string) => {
    const draft = maskDateInput(value);
    const parsed = draft ? parseDateInput(draft) : '';
    setDateDrafts((current) => ({ ...current, [field]: draft }));
    setField(field, parsed ?? '');
    setDateError('');
  };

  const suggestionBase = publicMode ? '/public/busqueda' : '/busqueda';
  const autocompleteSkipAuth = publicMode;

  const submit = () => {
    const fechaDesde = dateDrafts.fechaDesde ? parseDateInput(dateDrafts.fechaDesde) : '';
    const fechaHasta = dateDrafts.fechaHasta ? parseDateInput(dateDrafts.fechaHasta) : '';
    if ((dateDrafts.fechaDesde && !fechaDesde) || (dateDrafts.fechaHasta && !fechaHasta)) {
      setShowAdvanced(true);
      setDateError('Ingresá fechas válidas en formato dd/mm/aaaa.');
      return;
    }
    if (fechaDesde && fechaHasta && fechaDesde > fechaHasta) {
      setShowAdvanced(true);
      setDateError('La fecha desde debe ser anterior o igual a la fecha hasta.');
      return;
    }
    setDateError('');
    onBuscar({
      ...values,
      fechaDesde: fechaDesde || '',
      fechaHasta: fechaHasta || '',
      pdf: values.pdf || 'todos',
      soloConPdf: '',
      operador: values.operador || 'AND',
      buscarEn: values.buscarEn || 'todo',
    });
  };

  return (
    <Card>
      <form
        className={`${consultaStyles.filtersCard} ${showHelp ? consultaStyles.filtersCardHelpOpen : ''}`}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className={consultaStyles.primarySearchRow}>
          <SearchAutocomplete
            label="Buscar jurisprudencia"
            value={values.q ?? ''}
            onChange={(nextValue) => setField('q', nextValue)}
            onSelect={(nextValue) => onBuscar({ ...values, q: nextValue, page: 1 })}
            endpoint={`${suggestionBase}/sugerencias`}
            skipAuth={autocompleteSkipAuth}
            placeholder="Tema, palabras, carátula o expediente"
            maxLength={SEARCH_QUERY_MAX_LENGTH}
          />
          <div className={sentenciaStyles.inlineActions}>
            {publicMode ? (
              <Button
                variant="secondary"
                aria-expanded={showAdvanced}
                aria-controls="public-search-filters"
                onClick={() => setShowAdvanced((current) => !current)}
              >
                {showAdvanced ? 'Menos filtros' : 'Más filtros'}
              </Button>
            ) : null}
            <Button type="submit">Buscar</Button>
          </div>
        </div>

        <div
          id="public-search-filters"
          className={`${consultaStyles.filtersGrid} ${publicMode ? consultaStyles.publicFilterGrid : ''} ${publicMode && showAdvanced ? consultaStyles.publicFilterGridOpen : ''}`}
        >
          <Select label="Tema" value={values.tema ?? ''} onChange={(event) => setField('tema', event.target.value)} options={[{ label: 'Todos los temas', value: '' }, ...temas.map((item) => ({ label: item, value: item }))]} />
          {salas.length ? (
            <Select label="Sala" value={values.sala ?? ''} onChange={(event) => setField('sala', event.target.value)} options={[{ label: 'Todas las salas', value: '' }, ...salas.map((item) => ({ label: item, value: item }))]} />
          ) : <Input label="Sala" value={values.sala ? (values.sala.toLowerCase().startsWith('sala') ? values.sala : `Sala ${values.sala}`) : ''} placeholder="Ej.: Sala H" onChange={(event) => setField('sala', event.target.value)} />}
          {tiposFallo.length ? (
            <Select label="Tipo de fallo" value={values.tipoFallo ?? ''} onChange={(event) => setField('tipoFallo', event.target.value)} options={[{ label: 'Todos los tipos', value: '' }, ...tiposFallo.map((item) => ({ label: item, value: item }))]} />
          ) : <Input label="Tipo de fallo" value={values.tipoFallo ?? ''} placeholder="Ej.: Sentencia" onChange={(event) => setField('tipoFallo', event.target.value)} />}
          <Input label="Fecha desde (dd/mm/aaaa)" type="text" inputMode="numeric" autoComplete="off" maxLength={10} placeholder="dd/mm/aaaa"
            aria-invalid={fromError || undefined} aria-describedby={fromError ? dateErrorId : undefined}
            value={dateDrafts.fechaDesde} onChange={(event) => setDateDraft('fechaDesde', event.target.value)} />
          <Input label="Fecha hasta (dd/mm/aaaa)" type="text" inputMode="numeric" autoComplete="off" maxLength={10} placeholder="dd/mm/aaaa"
            aria-invalid={toError || undefined} aria-describedby={toError ? dateErrorId : undefined}
            value={dateDrafts.fechaHasta} onChange={(event) => setDateDraft('fechaHasta', event.target.value)} />
          <Input label="Expediente" value={values.expediente ?? ''} onChange={(event) => setField('expediente', event.target.value)} />
        </div>
        {dateError ? <p id={dateErrorId} className={consultaStyles.filterValidation} role="alert">{dateError}</p> : null}

        {showAdvanced ? (
          <div className={consultaStyles.filtersGrid}>
            <Input label="Frase exacta" value={values.fraseExacta ?? ''} onChange={(event) => setField('fraseExacta', event.target.value)} />
            <Input label="Excluir" value={values.excluir ?? ''} onChange={(event) => setField('excluir', event.target.value)} />
            <Select label="Coincidencia" value={values.operador ?? 'AND'} onChange={(event) => setField('operador', event.target.value)} options={[{ label: 'Incluir todos los términos', value: 'AND' }, { label: 'Incluir cualquiera', value: 'OR' }]} />
            <Select label="Buscar en" value={values.buscarEn ?? 'todo'} onChange={(event) => setField('buscarEn', event.target.value)} options={buscarEnOptions} />
            {tribunalesOrigen.length ? (
              <Select label="Tribunal de origen" value={values.tribunalOrigen ?? ''} onChange={(event) => setField('tribunalOrigen', event.target.value)} options={[{ label: 'Todos', value: '' }, ...tribunalesOrigen.map((item) => ({ label: item, value: item }))]} />
            ) : <Input label="Tribunal de origen" value={values.tribunalOrigen ?? ''} onChange={(event) => setField('tribunalOrigen', event.target.value)} />}
            <Input label="Magistrados" value={values.magistrados ?? ''} onChange={(event) => setField('magistrados', event.target.value)} />
            <Input label="Carátula" value={values.caratula ?? ''} onChange={(event) => setField('caratula', event.target.value)} />
            <Input label="Actor" value={values.actor ?? ''} onChange={(event) => setField('actor', event.target.value)} />
            <Input label="Demandado" value={values.demandado ?? ''} onChange={(event) => setField('demandado', event.target.value)} />
            <Input label="Objeto" value={values.objeto ?? ''} onChange={(event) => setField('objeto', event.target.value)} />
            <Input label="N° sentencia" value={values.numeroSentencia ?? ''} onChange={(event) => setField('numeroSentencia', event.target.value)} />
            <Input label="N° sumario" value={values.numeroSumario ?? ''} onChange={(event) => setField('numeroSumario', event.target.value)} />
            <Input label="Año" value={values.anio ?? ''} onChange={(event) => setField('anio', event.target.value)} />
            <Select label="PDF" value={values.pdf || (values.soloConPdf === 'true' ? 'conPdf' : 'todos')} onChange={(event) => setField('pdf', event.target.value)} options={pdfOptions} />
            <Select label="Orden" value={values.sortBy ?? 'relevancia'} onChange={(event) => setField('sortBy', event.target.value)} options={[{ label: 'Relevancia', value: 'relevancia' }, { label: 'Fecha', value: 'fecha' }, { label: 'Sala', value: 'sala' }, { label: 'Número sentencia', value: 'numeroSentencia' }]} />
            <Select label="Sentido" value={values.sortOrder ?? 'desc'} onChange={(event) => setField('sortOrder', event.target.value)} options={[{ label: 'Desc', value: 'desc' }, { label: 'Asc', value: 'asc' }]} />
            {mostrarFiltrosInternos ? (
              <>
                <Select label="Publicado" value={values.publicado ?? ''} onChange={(event) => setField('publicado', event.target.value)} options={[{ label: 'Todos', value: '' }, { label: 'Publicado', value: 'true' }, { label: 'No publicado', value: 'false' }]} />
                <Select label="Activo" value={values.activo ?? ''} onChange={(event) => setField('activo', event.target.value)} options={[{ label: 'Todos', value: '' }, { label: 'Activo', value: 'true' }, { label: 'Inactivo', value: 'false' }]} />
                <Select label="Destacada" value={values.destacada ?? ''} onChange={(event) => setField('destacada', event.target.value)} options={[{ label: 'Todas', value: '' }, { label: 'Destacadas', value: 'true' }]} />
              </>
            ) : null}
          </div>
        ) : null}

        {publicMode ? (
          <details className={consultaStyles.mobileSearchActions}>
            <summary>Más acciones</summary>
            <div>
              {secondaryActions}
              {onCopiarEnlace ? <Button variant="secondary" onClick={onCopiarEnlace}>Copiar enlace</Button> : null}
            </div>
          </details>
        ) : null}
        <div className={`${sentenciaStyles.inlineActions} ${publicMode ? consultaStyles.publicSearchActionsDesktop : ''}`}>
          {secondaryActions}
        </div>
        <SearchHelpModal open={showHelp} onClose={() => setShowHelp(false)} />
      </form>
    </Card>
  );
}
