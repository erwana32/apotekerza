import { useNavigate } from "react-router-dom";

import { PATHS } from "@/paths";
import { flash } from "@/shared/list/flashState";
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
        back={{ to: PATHS.masterdata.contacts.list, label: "Kontak" }}
        title="Kontak baru"
        description="Pilih peran kontak. Hanya pemasok yang boleh berstatus PBF."
      />
      <ContactForm
        cancelTo={PATHS.masterdata.contacts.list}
        mode="create"
        defaultValues={defaultContactFormValues}
        onSubmit={async (values) => {
          const contact = await createContact.mutateAsync(values);
          navigate(PATHS.masterdata.contacts.list, flash(`Kontak "${contact.name}" disimpan.`));
        }}
      />
    </div>
  );
}
