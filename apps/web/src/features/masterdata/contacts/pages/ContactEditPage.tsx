import { useNavigate, useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { RecordMeta } from "@/shared/components/RecordMeta";
import { messageForCode } from "@/shared/errorMessages";
import { flash } from "@/shared/list/flashState";
import { HistoryPanel } from "@/shared/history/HistoryPanel";

import { ContactForm } from "../components/ContactForm";
import { useContact, useUpdateContact } from "../hooks/useContacts";
import type { ContactFormValues } from "../schemas/contactFormSchema";

/** ContactEditPage replaces a contact; a contact is deactivated, never deleted. */
export function ContactEditPage() {
  const { contactId = "" } = useParams<{ contactId: string }>();
  const navigate = useNavigate();
  const query = useContact(contactId);
  const updateContact = useUpdateContact(contactId);

  if (!contactId) {
    return (
      <PageError
        title="Ubah kontak"
        back={{ to: PATHS.masterdata.contacts.list, label: "Kontak" }}
        message={messageForCode("CONTACT_NOT_FOUND")}
      />
    );
  }
  if (query.isLoading) {
    return (
    <PageLoading
      title="Ubah kontak"
      back={{ to: PATHS.masterdata.contacts.list, label: "Kontak" }}
      label="Memuat kontak…"
    />
  );
  }
  if (query.isError) {
    return (
      <PageError
        title="Ubah kontak"
        back={{ to: PATHS.masterdata.contacts.list, label: "Kontak" }}
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }
  const data = query.data;
  if (!data) {
    return (
    <PageLoading
      title="Ubah kontak"
      back={{ to: PATHS.masterdata.contacts.list, label: "Kontak" }}
      label="Memuat kontak…"
    />
  );
  }

  const defaultValues: ContactFormValues = {
    name: data.name,
    isSupplier: data.isSupplier,
    isCustomer: data.isCustomer,
    isPbf: data.isPbf,
    address: data.address ?? "",
    phone: data.phone ?? "",
    email: data.email ?? "",
    notes: data.notes ?? "",
    isActive: data.isActive,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: PATHS.masterdata.contacts.list, label: "Kontak" }}
        title={`Ubah ${data.name}`}
        description="Peran dan data kontak dapat diubah."
        meta={
          <RecordMeta
            createdAt={data.createdAt}
            updatedAt={data.updatedAt}
            createdBy={data.createdBy}
            updatedBy={data.updatedBy}
          />
        }
      />
      <ContactForm
        cancelTo={PATHS.masterdata.contacts.list}
        mode="edit"
        defaultValues={defaultValues}
        onSubmit={async (values) => {
          const contact = await updateContact.mutateAsync(values);
          navigate(PATHS.masterdata.contacts.list, flash(`Perubahan kontak "${contact.name}" disimpan.`));
        }}
      />
      <HistoryPanel entity="contact" entityId={data.id} />
    </div>
  );
}
