import { useState, useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { UserPlus, AlertCircle, Loader2 } from "lucide-react";
import { AddLearnerDialog } from "@/components/AddLearnerDialog";
import { useSystemSettings } from "@/hooks/useSystemSettings";

interface OutletContext {
  teacher: any;
}

export default function TeacherAddLearners() {
  const { teacher } = useOutletContext<OutletContext>();
  const [dialogOpen, setDialogOpen] = useState(false);
  const { canTeachersAddLearners, loading } = useSystemSettings();
  
  const isEnabled = canTeachersAddLearners();

  if (loading) {
    return (
      <div className="w-full px-3 md:px-6 py-4 flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="w-full max-w-full overflow-x-hidden px-3 sm:px-4 md:px-6 py-4 md:py-6 space-y-6">
      {/* Page Header */}
      <div className="space-y-1">
        <h1 className="text-xl font-bold">Add Learners</h1>
        <p className="text-sm text-muted-foreground">
          Register new learners to the school system
        </p>
      </div>

      {!isEnabled ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Feature Disabled</AlertTitle>
          <AlertDescription>
            The ability to add learners has been disabled by the administrator. 
            Please contact your school admin if you need to register a new learner.
          </AlertDescription>
        </Alert>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-muted-foreground" />
              New Learner Registration
            </CardTitle>
            <CardDescription>
              Click the button below to open the learner registration form. 
              You can add learner details, parent information, and academic records.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="bg-muted/50 rounded-lg p-4">
                <h3 className="font-medium mb-2">Before you begin:</h3>
                <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                  <li>Ensure you have all required learner information ready</li>
                  <li>Parent/Guardian contact details are required</li>
                  <li>Select the appropriate grade and stream for the learner</li>
                  <li>Medical information should be provided if applicable</li>
                </ul>
              </div>
              
              <Button 
                size="lg" 
                onClick={() => setDialogOpen(true)}
                className="w-full sm:w-auto"
              >
                <UserPlus className="mr-2 h-5 w-5" />
                Add New Learner
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <AddLearnerDialog 
        open={dialogOpen} 
        onOpenChange={setDialogOpen} 
      />
    </div>
  );
}
