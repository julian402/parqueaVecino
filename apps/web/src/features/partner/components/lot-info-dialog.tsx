'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  AMENITIES,
  parkingLotInputSchema,
  type ParkingLot,
  type ParkingLotInput,
} from '@parqueavecino/contracts';
import { Button, Dialog, Input } from '@parqueavecino/ui';
import { useQueryClient } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { PlaceSearch } from '@/features/search/components/place-search';
import {
  getPartnerParkingLotsListQueryKey,
  getPartnerSummaryQueryKey,
  usePartnerParkingLotsCreate,
  usePartnerParkingLotsUpdate,
} from '@/lib/api/generated/partner/partner';
import { HttpError } from '@/lib/api/http';

/** Qué abre el diálogo: un parqueadero existente, uno nuevo o nada (cerrado). */
export type LotDialogTarget = ParkingLot | 'new' | null;

/** Datos del parqueadero (nombre, dirección, ubicación, descripción y servicios). */
export function LotInfoDialog({
  target,
  onClose,
}: {
  target: LotDialogTarget;
  onClose: () => void;
}) {
  const t = useTranslations('partner.edit');
  const isNew = target === 'new';
  return (
    <Dialog
      open={target !== null}
      onClose={onClose}
      title={isNew ? t('createTitle') : t('infoTitle')}
      description={isNew ? t('createHint') : target?.name}
      closeLabel={t('cancel')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button type="submit" form="lot-info-form">
            {isNew ? t('create') : t('saveInfo')}
          </Button>
        </>
      }
    >
      {/* key: el formulario arranca con los datos del parqueadero que se abrió. */}
      {target !== null && (
        <LotInfoForm key={isNew ? 'new' : target.id} lot={isNew ? null : target} onDone={onClose} />
      )}
    </Dialog>
  );
}

type FormInput = z.input<typeof parkingLotInputSchema>;

function defaults(lot: ParkingLot | null): Partial<FormInput> {
  if (!lot) return { name: '', address: '', city: '', amenities: [] };
  return {
    name: lot.name,
    address: lot.address,
    neighborhood: lot.neighborhood ?? undefined,
    city: lot.city,
    latitude: lot.latitude,
    longitude: lot.longitude,
    description: lot.description ?? undefined,
    amenities: lot.amenities,
  };
}

const optionalText = {
  setValueAs: (value: string) => (value.trim() === '' ? undefined : value),
};

function LotInfoForm({ lot, onDone }: { lot: ParkingLot | null; onDone: () => void }) {
  const t = useTranslations('partner.edit');
  const tEnums = useTranslations('enums');
  const queryClient = useQueryClient();
  const create = usePartnerParkingLotsCreate();
  const update = usePartnerParkingLotsUpdate();
  const mutation = lot ? update : create;
  const form = useForm<FormInput, unknown, ParkingLotInput>({
    resolver: zodResolver(parkingLotInputSchema),
    defaultValues: defaults(lot),
  });
  const errors = form.formState.errors;
  const latitude = form.watch('latitude');
  const longitude = form.watch('longitude');
  const located = typeof latitude === 'number' && typeof longitude === 'number';

  const submit = form.handleSubmit(async (data) => {
    if (lot) await update.mutateAsync({ id: lot.id, data });
    else await create.mutateAsync({ data });
    void queryClient.invalidateQueries({ queryKey: getPartnerParkingLotsListQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getPartnerSummaryQueryKey() });
    onDone();
  });

  return (
    <form
      id="lot-info-form"
      onSubmit={(e) => void submit(e)}
      className="flex flex-col gap-4"
      noValidate
    >
      <Input label={t('name')} error={errors.name?.message} {...form.register('name')} />
      <Input label={t('address')} error={errors.address?.message} {...form.register('address')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label={t('neighborhood')}
          error={errors.neighborhood?.message}
          {...form.register('neighborhood', optionalText)}
        />
        <Input label={t('city')} error={errors.city?.message} {...form.register('city')} />
      </div>
      <div className="flex flex-col gap-1">
        <PlaceSearch
          label={t('location')}
          onSelect={(place) => {
            form.setValue('latitude', place.latitude, { shouldValidate: true });
            form.setValue('longitude', place.longitude, { shouldValidate: true });
          }}
        />
        <p
          className={
            errors.latitude || errors.longitude
              ? 'text-sm text-danger'
              : 'flex items-center gap-1 text-sm text-muted'
          }
          role={errors.latitude || errors.longitude ? 'alert' : undefined}
        >
          {located && <MapPin aria-hidden className="size-4 shrink-0" />}
          {errors.latitude || errors.longitude
            ? t('locationRequired')
            : located
              ? t('locationSet', { lat: latitude.toFixed(5), lng: longitude.toFixed(5) })
              : t('locationHint')}
        </p>
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-bold text-ink">{t('description')}</span>
        <textarea
          rows={3}
          className="rounded-md border-2 border-line bg-surface px-4 py-3 text-ink focus:border-brand focus:ring-4 focus:ring-brand/25 focus:outline-none"
          {...form.register('description', optionalText)}
        />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-bold text-ink">{t('amenities')}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {AMENITIES.map((amenity) => (
            <label key={amenity} className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                value={amenity}
                className="size-4 accent-brand"
                {...form.register('amenities')}
              />
              {tEnums(`amenity.${amenity}`)}
            </label>
          ))}
        </div>
      </fieldset>
      {mutation.error instanceof HttpError && (
        <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
          {mutation.error.message}
        </p>
      )}
    </form>
  );
}
