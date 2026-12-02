import { useNavigate, useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Alert } from "@/shared/ui/Alert";
import { Spinner } from "@/shared/ui/Spinner";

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
    return <Alert>Kontak tidak ditemukan.</Alert>;
  }
  if (query.isLoading) {
    return <Spinner label="Memuat kontak…" />;
  }
  if (query.isError) {
    return <Alert>{messageForError(query.error)}</Alert>;
  }
  const data = query.data;
  if (!data) {
    return <Spinner label="Memuat kontak…" />;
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
      <PageHeader title={`Ubah ${data.name}`} description="Peran dan data kontak dapat diubah." />
      <ContactForm
        mode="edit"
        defaultValues={defaultValues}
        onSubmit={async (values) => {
          const contact = await updateContact.mutateAsync(values);
          navigate(PATHS.masterdata.contacts.detail(contact.id));
        }}
      />
      <HistoryPanel entity="contact" entityId={data.id} />
    </div>
  );
}
