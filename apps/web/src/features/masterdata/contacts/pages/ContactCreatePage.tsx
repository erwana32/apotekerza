import { useNavigate } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageHeader } from "@/shared/components/PageHeader";

import { ContactForm } from "../components/ContactForm";
import { useCreateContact } from "../hooks/useContacts";
import { defaultContactFormValues } from "../schemas/contactFormSchema";

/** ContactCreatePage creates a supplier, a customer, or both. */
export function ContactCreatePage() {
  const navigate = useNavigate();
  const createContact = useCreateContact();

  return (
    <div>
      <PageHeader
        title="Kontak baru"
        description="Pilih peran kontak. Hanya pemasok yang boleh berstatus PBF."
      />
      <ContactForm
        mode="create"
        defaultValues={defaultContactFormValues}
        onSubmit={async (values) => {
          const contact = await createContact.mutateAsync(values);
          navigate(PATHS.masterdata.contacts.detail(contact.id));
        }}
      />
    </div>
  );
}
