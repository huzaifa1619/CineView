import { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Building2, Image, Info, Settings } from 'lucide-react';
import { AdminEditPanel, AdminEditor, useAdminLeaveGuard } from '../../components/admin/AdminEditor';
import { AdminFormActions, AdminImageField, AdminNotice } from '../../components/admin/AdminUi';
import { useToasts } from '../../components/Toasts';
import { AdminField, AdminQueryState, control, useAdminQuery } from '../../components/admin/AdminWorkspace';
import { CinemaFacilityFields, CinemaLocationFields, coordinateError } from '../../components/admin/CinemaLocationFields';
import { createAdminCinema, fetchAdminCinemas, updateAdminCinema } from '../../services/adminService';

const parent = { to: '/admin/cinemas', label: 'Cinemas' };
const fields = [
  ['name', 'Cinema Name *', 150], ['city', 'City *', 80], ['address', 'Address *', 255], ['phoneNumber', 'Public contact number', 32],
];

function formValues(cinema) {
  return {
    name: cinema?.name ?? '', city: cinema?.city ?? '', address: cinema?.address ?? '',
    isActive: cinema?.isActive ?? true, phoneNumber: cinema?.phoneNumber ?? '',
    latitude: String(cinema?.latitude ?? ''), longitude: String(cinema?.longitude ?? ''),
    facilities: cinema?.facilities ?? [],
  };
}

function CinemaForm({ cinema }) {
  const [form, setForm] = useState(() => formValues(cinema));
  const [file, setFile] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { notify, clear } = useToasts();
  const errorKey = `cinema-save-${cinema?.id ?? 'new'}`;
  const guard = useAdminLeaveGuard(dirty, saving);
  const update = (values) => { setDirty(true); setForm((current) => ({ ...current, ...values })); };

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    const validation = coordinateError(form);
    setError(validation);
    if (validation) return;
    setSaving(true);
    clear(errorKey);
    try {
      const data = new FormData();
      const original = formValues(cinema);
      for (const [key, value] of Object.entries(form)) {
        const serialize = (field) => key === 'facilities' ? JSON.stringify(field) : String(field).trim();
        if (!cinema || serialize(value) !== serialize(original[key])) data.append(key, serialize(value));
      }
      if (file) data.append('image', file);
      if (cinema) await updateAdminCinema(cinema.id, data);
      else await createAdminCinema(data);
      guard.finish(parent.to, cinema ? 'Cinema updated.' : 'Cinema added.');
    } catch (failure) {
      const message = failure.message || 'Could not save this cinema.';
      if (failure.status === 400) setError(message);
      else notify(message, { tone: 'error', key: errorKey, duration: failure.status === 409 ? null : undefined });
    }
    finally { setSaving(false); }
  }

  return <>
    <form onSubmit={save} className="admin-cinema-form space-y-4 text-sm">
      <fieldset disabled={saving} className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <AdminEditPanel title="Basic Information" icon={Info}>
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map(([key, label, maxLength]) => <AdminField key={key} label={label}>
                <input id={'cinema-' + (key === 'phoneNumber' ? 'phone' : key)} className={control}
                  type={key === 'phoneNumber' ? 'tel' : 'text'} maxLength={maxLength} required={key !== 'phoneNumber'}
                  value={form[key]} onChange={(event) => update({ [key]: event.target.value })} />
              </AdminField>)}
            </div>
            {cinema && <p className="mt-3 text-xs text-zinc-400">{cinema.hallCount} halls · {cinema.totalSeats} seats</p>}
          </AdminEditPanel>
          <AdminEditPanel title="Status & Visibility" icon={Settings}>
            <label className="flex items-center gap-2 text-zinc-200">
              <input type="checkbox" className="size-4 accent-red-600" checked={form.isActive}
                onChange={(event) => update({ isActive: event.target.checked })} />
              Cinema is Active
            </label>
          </AdminEditPanel>
          <section className="admin-edit-panel admin-edit-panel-body">
            <CinemaFacilityFields values={form.facilities} existing={cinema?.facilities ?? []} onChange={(facilities) => update({ facilities })} />
          </section>
        </div>
        <div className="space-y-4">
          <AdminEditPanel title="Cinema Artwork" icon={Image}>
            <AdminImageField name="cinema-image" label="Cinema image (optional)" wide file={file}
              current={cinema?.imagePath} onChange={(image) => { setFile(image); setDirty(true); }} />
          </AdminEditPanel>
          <CinemaLocationFields form={form} update={update} busy={saving} />
        </div>
      </fieldset>
      <div className="admin-edit-footer">
        {error && <AdminNotice error>{error}</AdminNotice>}
        <AdminFormActions label={cinema ? 'Save Changes' : 'Save Cinema'} busy={saving} onCancel={() => navigate(parent.to)} />
      </div>
    </form>
    {guard.dialog}
  </>;
}

export default function AdminCinemaEditorPage() {
  const { id } = useParams();
  const load = useCallback(async () => {
    const { cinemas } = await fetchAdminCinemas();
    const cinema = cinemas.find((entry) => String(entry.id) === id);
    if (!cinema) throw new Error('Cinema not found.');
    return cinema;
  }, [id]);
  const query = useAdminQuery(id ? load : null);
  return <AdminEditor title={id ? 'Edit Cinema' : 'Add Cinema'} description={id ? 'Update cinema details, facilities and location.' : 'Create a new cinema location for CineView.'}
    icon={Building2} parent={parent}>
    {id && <AdminQueryState query={query} label="Loading cinema…" />}
    {(!id || (!query.loading && query.data)) && <CinemaForm key={id ?? 'new'} cinema={query.data} />}
  </AdminEditor>;
}
