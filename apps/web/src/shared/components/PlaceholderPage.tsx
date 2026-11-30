import { PageHeader } from "@/shared/components/PageHeader";
import { Card, CardContent } from "@/shared/ui/Card";

export type PlaceholderPageProps = {
  title: string;
  description?: string;
};

/**
 * PlaceholderPage stands in for a screen that a later slice builds (the identity
 * screens arrive in Prompt 1.3c). It keeps the route tree and the permission
 * checks complete now, so the guard and the menu can be exercised end to end.
 */
export function PlaceholderPage({ title, description }: PlaceholderPageProps) {
  return (
    <div>
      <PageHeader title={title} description={description} />
      <Card>
        <CardContent>
          <p className="text-sm text-ink-muted">
            Layar ini akan dibangun pada tahap berikutnya.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
