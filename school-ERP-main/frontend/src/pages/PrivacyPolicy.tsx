import { ArrowLeft, Shield } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { usePublicSchoolInfo } from "@/hooks/usePublicSchoolInfo";
import { PageMeta } from "@/components/SEO/PageMeta";
import { useLanguage } from "@/contexts/LanguageContext";

export default function PrivacyPolicy() {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const { schoolInfo } = usePublicSchoolInfo();
  const schoolName = schoolInfo?.school_name || "The School";
  
  // Check if user came from the apply page
  const fromApply = location.state?.fromApply === true;
  
  const handleGoBack = () => {
    if (fromApply) {
      navigate("/apply", { state: { returnToReview: true } });
    } else {
      navigate(-1);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/5 to-background">
      <PageMeta 
        title={`Data Privacy Policy - ${schoolName}`}
        description={`Data protection and privacy policy for ${schoolName} in accordance with the Kenya Data Protection Act, 2019.`}
        keywords="data privacy, data protection, Kenya DPA, personal data, school privacy policy"
      />
      
      {/* Header */}
      <header className="bg-background border-b sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={handleGoBack} className="shrink-0">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-3">
            <Shield className="h-8 w-8 text-foreground" />
            <div>
              <h1 className="font-bold text-lg">{translatePage("Data Privacy Policy")}</h1>
              <p className="text-xs text-muted-foreground">{translatePage("Kenya Data Protection Act, 2019")}</p>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-4xl">
        <Card>
          <CardContent className="prose prose-sm dark:prose-invert max-w-none p-6 md:p-8">
            <div className="text-center mb-8">
              <h1 className="text-2xl font-bold mb-2">{translatePage("Data Protection & Privacy Policy")}</h1>
              <p className="text-muted-foreground">{schoolName}</p>
              <p className="text-sm text-muted-foreground">{translatePage("Last Updated: January 2026")}</p>
            </div>

            <section className="mb-8">
              <h2 className="text-lg font-semibold mb-3 text-foreground">{translatePage("1. Introduction")}</h2>
              <p className="text-sm text-muted-foreground mb-3">
                {schoolName}  {translatePage("(\"we,\" \"our,\" or \"the School\") is committed to protecting the privacy and personal data \n                of all individuals whose information we collect and process. This policy outlines how we collect, use, \n                store, and protect personal data in accordance with the")} <strong>{translatePage("Kenya Data Protection Act, 2019")}</strong>

                {translatePage("and the regulations issued thereunder by the Office of the Data Protection Commissioner (ODPC).")}
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-lg font-semibold mb-3 text-foreground">{translatePage("2. Data Controller")}</h2>
              <p className="text-sm text-muted-foreground mb-3">
                {schoolName}  {translatePage("is the Data Controller responsible for the personal data collected through our \n                online application system, student management system, and related services.")}
              </p>
              {schoolInfo?.email && (
                <p className="text-sm text-muted-foreground">
                  <strong>{translatePage("Contact:")}</strong> {schoolInfo.email}
                </p>
              )}
              {schoolInfo?.phone && (
                <p className="text-sm text-muted-foreground">
                  <strong>{translatePage("Phone:")}</strong> {schoolInfo.phone}
                </p>
              )}
            </section>

            <section className="mb-8">
              <h2 className="text-lg font-semibold mb-3 text-foreground">{translatePage("3. Personal Data We Collect")}</h2>
              <p className="text-sm text-muted-foreground mb-3">{translatePage("We may collect the following categories of personal data:")}</p>
              <ul className="list-disc pl-6 text-sm text-muted-foreground space-y-1">
                <li><strong>{translatePage("Child/Learner Information:")}</strong>  {translatePage("Full name, date of birth, gender, photograph, birth certificate number, previous school details")}</li>
                <li><strong>{translatePage("Parent/Guardian Information:")}</strong>  {translatePage("Full name, phone number, email address, occupation, physical address, residence")}</li>
                <li><strong>{translatePage("Medical Information:")}</strong>  {translatePage("Allergies, medical conditions, emergency contact details")}</li>
                <li><strong>{translatePage("Academic Records:")}</strong>  {translatePage("Grades, performance records, attendance, conduct reports")}</li>
                <li><strong>{translatePage("Financial Information:")}</strong>  {translatePage("Fee payment records, invoice history")}</li>
              </ul>
            </section>

            <section className="mb-8">
              <h2 className="text-lg font-semibold mb-3 text-foreground">{translatePage("4. Legal Basis for Processing")}</h2>
              <p className="text-sm text-muted-foreground mb-3">

                {translatePage("Under the Kenya Data Protection Act, 2019 (Section 30), we process personal data based on:")}
              </p>
              <ul className="list-disc pl-6 text-sm text-muted-foreground space-y-1">
                <li><strong>{translatePage("Consent:")}</strong>  {translatePage("You have given explicit consent for processing your personal data for specific purposes")}</li>
                <li><strong>{translatePage("Contractual Necessity:")}</strong>  {translatePage("Processing is necessary for the performance of an educational services contract")}</li>
                <li><strong>{translatePage("Legal Obligation:")}</strong>  {translatePage("Processing is required to comply with educational regulations and government requirements")}</li>
                <li><strong>{translatePage("Legitimate Interests:")}</strong>  {translatePage("Processing is necessary for the legitimate interests of the School in providing quality education")}</li>
              </ul>
            </section>

            <section className="mb-8">
              <h2 className="text-lg font-semibold mb-3 text-foreground">{translatePage("5. Purpose of Data Processing")}</h2>
              <p className="text-sm text-muted-foreground mb-3">{translatePage("We use your personal data for the following purposes:")}</p>
              <ul className="list-disc pl-6 text-sm text-muted-foreground space-y-1">
                <li>{translatePage("Processing admission applications and enrollment")}</li>
                <li>{translatePage("Managing student records and academic performance")}</li>
                <li>{translatePage("Communicating with parents/guardians regarding student progress")}</li>
                <li>{translatePage("Fee management and financial record-keeping")}</li>
                <li>{translatePage("Health and safety management")}</li>
                <li>{translatePage("Compliance with Ministry of Education requirements")}</li>
                <li>{translatePage("Sending notifications and updates about school activities")}</li>
              </ul>
            </section>

            <section className="mb-8">
              <h2 className="text-lg font-semibold mb-3 text-foreground">{translatePage("6. Data Sharing and Disclosure")}</h2>
              <p className="text-sm text-muted-foreground mb-3">

                {translatePage("We do not sell, rent, or trade personal data to third parties. We may share data with:")}
              </p>
              <ul className="list-disc pl-6 text-sm text-muted-foreground space-y-1">
                <li>{translatePage("Ministry of Education and relevant government authorities as required by law")}</li>
                <li>{translatePage("Examination bodies (KNEC) for registration and certification purposes")}</li>
                <li>{translatePage("Healthcare providers in case of medical emergencies")}</li>
                <li>{translatePage("Service providers who assist us in operating our systems (under strict confidentiality agreements)")}</li>
              </ul>
            </section>

            <section className="mb-8">
              <h2 className="text-lg font-semibold mb-3 text-foreground">{translatePage("7. Data Security")}</h2>
              <p className="text-sm text-muted-foreground mb-3">

                {translatePage("In accordance with Section 41 of the Kenya Data Protection Act, 2019, we implement appropriate \n                technical and organizational measures to protect personal data against unauthorized access, \n                alteration, disclosure, or destruction. These measures include:")}
              </p>
              <ul className="list-disc pl-6 text-sm text-muted-foreground space-y-1">
                <li>{translatePage("Encrypted data transmission and storage")}</li>
                <li>{translatePage("Access controls and authentication systems")}</li>
                <li>{translatePage("Regular security assessments and updates")}</li>
                <li>{translatePage("Staff training on data protection")}</li>
              </ul>
            </section>

            <section className="mb-8">
              <h2 className="text-lg font-semibold mb-3 text-foreground">{translatePage("8. Data Retention")}</h2>
              <p className="text-sm text-muted-foreground mb-3">

                {translatePage("We retain personal data only for as long as necessary to fulfill the purposes for which it was \n                collected, or as required by applicable laws and regulations. Student academic records may be \n                retained for extended periods as required by educational regulations.")}
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-lg font-semibold mb-3 text-foreground">{translatePage("9. Your Rights Under the Kenya Data Protection Act")}</h2>
              <p className="text-sm text-muted-foreground mb-3">

                {translatePage("As a data subject, you have the following rights under Sections 26-29 of the Act:")}
              </p>
              <ul className="list-disc pl-6 text-sm text-muted-foreground space-y-1">
                <li><strong>{translatePage("Right to be Informed:")}</strong>  {translatePage("To know what data we hold about you and how we use it")}</li>
                <li><strong>{translatePage("Right of Access:")}</strong>  {translatePage("To request a copy of your personal data")}</li>
                <li><strong>{translatePage("Right to Rectification:")}</strong>  {translatePage("To request correction of inaccurate or incomplete data")}</li>
                <li><strong>{translatePage("Right to Erasure:")}</strong>  {translatePage("To request deletion of your data (subject to legal requirements)")}</li>
                <li><strong>{translatePage("Right to Object:")}</strong>  {translatePage("To object to certain types of data processing")}</li>
                <li><strong>{translatePage("Right to Data Portability:")}</strong>  {translatePage("To receive your data in a commonly used format")}</li>
              </ul>
              <p className="text-sm text-muted-foreground mt-3">

                {translatePage("To exercise any of these rights, please contact us using the contact information provided above.")}
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-lg font-semibold mb-3 text-foreground">{translatePage("10. Children&apos;s Data")}</h2>
              <p className="text-sm text-muted-foreground mb-3">

                {translatePage("We are particularly committed to protecting the personal data of children. In accordance with \n                Section 33 of the Kenya Data Protection Act, 2019, we process children&apos;s data only with the \n                consent of a parent or guardian, and we implement enhanced safeguards for such data.")}
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-lg font-semibold mb-3 text-foreground">{translatePage("11. Cross-Border Data Transfers")}</h2>
              <p className="text-sm text-muted-foreground mb-3">

                {translatePage("In compliance with Section 48 of the Kenya Data Protection Act, 2019, we ensure that any \n                cross-border transfer of personal data is conducted only to countries that provide adequate \n                data protection, or where appropriate safeguards are in place.")}
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-lg font-semibold mb-3 text-foreground">{translatePage("12. Complaints")}</h2>
              <p className="text-sm text-muted-foreground mb-3">

                {translatePage("If you believe your data protection rights have been violated, you have the right to lodge a \n                complaint with the")} <strong>{translatePage("Office of the Data Protection Commissioner (ODPC)")}</strong>:
              </p>
              <p className="text-sm text-muted-foreground">

                {translatePage("Website:")} <a href="https://www.odpc.go.ke" target="_blank" rel="noopener noreferrer" className="text-foreground hover:underline">{translatePage("www.odpc.go.ke")}</a>
              </p>
            </section>

            <section className="mb-8">
              <h2 className="text-lg font-semibold mb-3 text-foreground">{translatePage("13. Changes to This Policy")}</h2>
              <p className="text-sm text-muted-foreground mb-3">

                {translatePage("We may update this privacy policy from time to time to reflect changes in our practices or \n                applicable laws. We will notify you of any material changes by posting the updated policy on \n                our website.")}
              </p>
            </section>

            <section className="border-t pt-6 mt-8">
              <h2 className="text-lg font-semibold mb-3 text-primary">{translatePage("14. Consent Declaration")}</h2>
              <p className="text-sm text-muted-foreground mb-3">

                {translatePage("By submitting an application or using our services, you acknowledge that you have read and \n                understood this Data Protection & Privacy Policy and consent to the collection, processing, \n                and use of personal data as described herein, in accordance with the Kenya Data Protection Act, 2019.")}
              </p>
            </section>

            <div className="mt-8 text-center">
              <Button onClick={handleGoBack}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                {fromApply ? "Back to Application" : "Go Back"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
