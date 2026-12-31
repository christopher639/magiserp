import { useState, useEffect } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { TEACHER_SESSION_KEY } from "@/constants/sessionKeys";
import { useLanguage } from "@/contexts/LanguageContext";

type TeacherSignatureAction = "upload" | "remove";

interface TeacherSignatureRequest {
  action: TeacherSignatureAction;
  teacherSessionToken: string;
  signerType?: string;
  signerId?: string | null;
  fileName?: string;
  fileData?: string;
  contentType?: string;
  signatureId?: string;
}

interface StaffSignature {
  id: string;
  signer_type: string;
  signer_id: string | null;
  signature_url: string;
  is_active: boolean;
  created_at: string;
}

export function useStaffSignatures() {
  const { t } = useLanguage();
  const [signatures, setSignatures] = useState<StaffSignature[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onloadend = () => {
        const result = reader.result as string;
        const commaIndex = result.indexOf(",");
        resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
      };
      reader.readAsDataURL(blob);
    });

  const getTeacherSessionToken = () =>
    typeof window !== "undefined" ? localStorage.getItem(TEACHER_SESSION_KEY) : null;

  const invokeTeacherSignatureFunction = async (payload: TeacherSignatureRequest) => {
    const { error, data } = await azureApi.functions.invoke("manage-teacher-signature", {
      body: JSON.stringify(payload),
    });

    if (error) throw error;
    if (!data?.success) {
      const errMsg = typeof data?.error === "string" ? data.error : "Unable to update signature";
      throw new Error(errMsg);
    }

    return data;
  };

  const fetchSignatures = async () => {
    try {
      const { data, error } = await azureApi
        .from("staff_signatures")
        .select("*")
        .eq("is_active", true);

      if (error) throw error;
      setSignatures(data || []);
    } catch (error: any) {
      console.error("Error fetching signatures:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSignatures();
  }, []);

  const getSignature = (signerType: string, signerId?: string | null) => {
    return signatures.find(
      (s) =>
        s.signer_type === signerType &&
        (signerId ? s.signer_id === signerId : !s.signer_id)
    );
  };

  const uploadSignature = async (
    signerType: string,
    signerId: string | null,
    file: Blob,
    fileName: string
  ) => {
    const teacherSessionToken = getTeacherSessionToken();
    if (teacherSessionToken) {
      try {
        const base64Data = await blobToBase64(file);
        const data = await invokeTeacherSignatureFunction({
          action: "upload",
          teacherSessionToken,
          signerType,
          signerId,
          fileName,
          fileData: base64Data,
          contentType: file.type || "image/png",
        });

        toast({ title: t("Success"), description: t("Signature saved successfully") });
        await fetchSignatures();
        return data.signatureUrl || null;
      } catch (error: any) {
        toast({
          title: t("Error"),
          description: error.message,
          variant: "destructive",
        });
        return null;
      }
    }

    try {
      const filePath = `${signerType}/${fileName}`;

      const { error: uploadError } = await azureApi.storage
        .from("signatures")
        .upload(filePath, file, { cacheControl: "3600", upsert: true });

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = azureApi.storage.from("signatures").getPublicUrl(filePath);

      // Upsert signature record
      const existing = getSignature(signerType, signerId);
      if (existing) {
        const { error } = await azureApi
          .from("staff_signatures")
          .update({ signature_url: publicUrl, updated_at: new Date().toISOString() })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await azureApi.from("staff_signatures").insert({
          signer_type: signerType,
          signer_id: signerId,
          signature_url: publicUrl,
        });
        if (error) throw error;
      }

      toast({ title: t("Success"), description: t("Signature saved successfully") });
      await fetchSignatures();
      return publicUrl;
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      return null;
    }
  };

  const removeSignature = async (id: string) => {
    const teacherSessionToken = getTeacherSessionToken();
    if (teacherSessionToken) {
      try {
        await invokeTeacherSignatureFunction({
          action: "remove",
          teacherSessionToken,
          signatureId: id,
        });
        toast({ title: t("Success"), description: t("Signature removed") });
        await fetchSignatures();
        return;
      } catch (error: any) {
        toast({
          title: t("Error"),
          description: error.message,
          variant: "destructive",
        });
        return;
      }
    }

    try {
      const { error } = await azureApi
        .from("staff_signatures")
        .delete()
        .eq("id", id);
      if (error) throw error;
      toast({ title: t("Success"), description: t("Signature removed") });
      await fetchSignatures();
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    }
  };

  return {
    signatures,
    loading,
    getSignature,
    uploadSignature,
    removeSignature,
    refetch: fetchSignatures,
  };
}
