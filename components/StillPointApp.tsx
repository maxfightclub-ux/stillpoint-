"use client";

/**
 * Root of the StillPoint work cycle. Renders exactly one phase at a time and
 * translates screen-level intents into session-machine actions.
 */

import { useState } from "react";
import type { ProjectType, TransitionRole } from "@/types";
import { useSessionMachine } from "@/hooks/useSessionMachine";
import { createId } from "@/lib/id";
import { nextInvitation } from "@/lib/heuristics";
import { clearClosureDraft, clearSetupDraft } from "@/lib/storage";
import HomeScreen from "@/components/home/HomeScreen";
import SessionSetupForm from "@/components/session/SessionSetupForm";
import SetupReview from "@/components/session/SetupReview";
import PreparationRitual from "@/components/ritual/PreparationRitual";
import WorkChamber from "@/components/chamber/WorkChamber";
import ClosureForm from "@/components/closure/ClosureForm";
import BlockComplete from "@/components/closure/BlockComplete";
import SessionHistory from "@/components/history/SessionHistory";
import ProjectHistory from "@/components/projects/ProjectHistory";
import DailyClosure from "@/components/daily/DailyClosure";
import ContinueReset from "@/components/transition/ContinueReset";
import ProjectTransition from "@/components/transition/ProjectTransition";
import ZenScene from "@/components/zen/ZenScene";
import HomeButton from "@/components/ui/HomeButton";
import SoundtrackToggle from "@/components/ui/SoundtrackToggle";
import VoiceToggle from "@/components/ui/VoiceToggle";

const ROLE_TO_TYPE: Partial<Record<TransitionRole, ProjectType>> = {
  Writer: "Writing",
  Student: "Studying",
  Builder: "Coding / Building",
  Researcher: "Research",
  Administrator: "Legal / Admin",
  Strategist: "Business",
};

export default function StillPointApp() {
  const {
    state,
    dispatch,
    submitClosure,
    deleteSession,
    deleteProject,
    clearSessions,
  } = useSessionMachine();

  // When set, the projects screen opens directly on this project's scroll
  // (the parked card's "View Project Scroll") instead of the list.
  const [scrollFocusId, setScrollFocusId] = useState<string | null>(null);

  // Until persisted state has loaded, render a quiet empty surface. The
  // server markup and the first client render are identical, so hydration
  // never mismatches.
  if (!state.booted) {
    return <main className="min-h-dvh" aria-busy="true" />;
  }

  const lastCompleted =
    state.sessions.find((s) => s.id === state.lastCompletedId) ?? null;

  // The distraction plan a project's last block used — carried into a
  // Return Path setup so the short ceremony never re-asks for it. Carried
  // answers stand in full view on the Review screen, never silently.
  const carriedFrom = (projectId: string) => {
    const latest = state.sessions
      .filter((s) => s.setup.projectId === projectId)
      .sort((a, b) => b.endedAt - a.endedAt)[0];
    return latest
      ? {
          expectedDistractions: latest.setup.expectedDistractions,
          countermeasure: latest.setup.countermeasure,
          halfBell: latest.setup.halfBell,
        }
      : {};
  };

  // Derived on render, persisted nowhere: the most sacred work waiting
  // beyond the parked slot (or the doorway back in when nothing is parked).
  const invitation = nextInvitation(state.sessions, state.continuity);

  const home = (
    <HomeScreen
      continuity={state.continuity}
      invitation={invitation}
      onBegin={() => dispatch({ type: "START_SETUP", prefill: null })}
      onResumeParked={() =>
        state.continuity &&
        dispatch({
          type: "START_SETUP",
          swift: true,
          prefill: {
            projectId: state.continuity.projectId,
            projectName: state.continuity.projectName,
            projectType: state.continuity.projectType,
            priority: state.continuity.priority,
            nextPhysicalAction: state.continuity.nextPhysicalAction,
            ...carriedFrom(state.continuity.projectId),
          },
        })
      }
      onAcceptInvitation={() =>
        invitation &&
        dispatch({
          type: "START_SETUP",
          swift: true,
          prefill: {
            projectId: invitation.projectId,
            projectName: invitation.projectName,
            projectType: invitation.projectType,
            priority: invitation.priority,
            nextPhysicalAction: invitation.nextPhysicalAction,
            ...carriedFrom(invitation.projectId),
          },
        })
      }
      onViewScroll={() => {
        if (!state.continuity) return;
        setScrollFocusId(state.continuity.projectId);
        dispatch({ type: "GO", to: "projects" });
      }}
      onReviewHistory={() => dispatch({ type: "GO", to: "history" })}
      onReviewProjects={() => {
        setScrollFocusId(null);
        dispatch({ type: "GO", to: "projects" });
      }}
      onCloseDay={() => dispatch({ type: "GO", to: "daily-closure" })}
    />
  );

  const screen = (() => {
    switch (state.phase) {
      case "home":
        return home;

    case "setup":
      return (
        <SessionSetupForm
          prefill={state.setupPrefill}
          draft={state.setupDraft}
          swift={state.setupSwift}
          onSubmit={(setup, swift) =>
            dispatch({ type: "SUBMIT_SETUP", setup, swift })
          }
          onCancel={() => dispatch({ type: "GO", to: "home" })}
        />
      );

    case "review":
      if (!state.active) return home;
      return (
        <SetupReview
          setup={state.active.setup}
          onEdit={() => dispatch({ type: "EDIT_SETUP" })}
          onPrepare={() => dispatch({ type: "BEGIN_RITUAL" })}
        />
      );

    case "ritual":
      if (!state.active) return home;
      return (
        <PreparationRitual
          setup={state.active.setup}
          step={state.active.ritualStep}
          swift={state.active.swiftReturn === true}
          sweep={state.active.sweep ?? []}
          onSweepChange={(items) => dispatch({ type: "SET_SWEEP", items })}
          onStepChange={(step) => dispatch({ type: "SET_RITUAL_STEP", step })}
          onBackToReview={() => dispatch({ type: "RITUAL_BACK" })}
          onEnterChamber={() =>
            dispatch({ type: "ENTER_CHAMBER", now: Date.now() })
          }
        />
      );

    case "chamber":
      if (!state.active) return home;
      return (
        <WorkChamber
          active={state.active}
          onCaptureDistraction={(type, description, obeyed, elapsedSeconds) =>
            dispatch({
              type: "CAPTURE_DISTRACTION",
              log: {
                id: createId(),
                timestamp: Date.now(),
                elapsedSeconds,
                type,
                description,
                obeyed,
              },
            })
          }
          onRecordBlocking={(description, resolution, elapsedSeconds, newNextAction) =>
            dispatch({
              type: "RECORD_BLOCKING",
              event: {
                id: createId(),
                timestamp: Date.now(),
                elapsedSeconds,
                description,
                resolution,
                ...(newNextAction ? { newNextAction } : {}),
              },
            })
          }
          onContinueThreeMinutes={(decisionId, smallestAction) =>
            dispatch({
              type: "CONTINUE_THREE_MINUTES",
              decisionId,
              smallestAction: smallestAction === "" ? null : smallestAction,
              now: Date.now(),
            })
          }
          onEnd={(reason, expired) =>
            dispatch({ type: "END_CHAMBER", now: Date.now(), reason, expired })
          }
        />
      );

    case "closure":
      if (!state.active) return home;
      return (
        <ClosureForm
          active={state.active}
          draft={state.closureDraft}
          persistenceError={state.closurePersistenceError}
          isSubmitting={state.pendingClosure !== null}
          onSubmit={(closure) => submitClosure(closure, Date.now())}
        />
      );

    case "complete":
      if (!lastCompleted) return home;
      return (
        <BlockComplete
          session={lastCompleted}
          onContinueProject={() => dispatch({ type: "GO", to: "continue-reset" })}
          onSwitchProject={() => dispatch({ type: "GO", to: "transition" })}
          onEndWorkCycle={() => dispatch({ type: "GO", to: "daily-closure" })}
          onReviewHistory={() => dispatch({ type: "GO", to: "history" })}
        />
      );

    case "continue-reset":
      if (!lastCompleted) return home;
      return (
        <ContinueReset
          session={lastCompleted}
          onDefineNextBlock={() =>
            dispatch({
              type: "START_SETUP",
              swift: true,
              prefill: {
                projectId: lastCompleted.setup.projectId,
                projectName: lastCompleted.setup.projectName,
                projectType: lastCompleted.setup.projectType,
                priority: lastCompleted.setup.priority,
                nextPhysicalAction: lastCompleted.nextPhysicalAction,
                expectedDistractions: lastCompleted.setup.expectedDistractions,
                countermeasure: lastCompleted.setup.countermeasure,
              },
            })
          }
        />
      );

    case "transition":
      if (!lastCompleted) return home;
      return (
        <ProjectTransition
          previousSession={lastCompleted}
          onCarryThought={(text) =>
            dispatch({
              type: "APPEND_CARRIED_THOUGHT",
              sessionId: lastCompleted.id,
              text,
            })
          }
          onAppointReturn={(at) => dispatch({ type: "APPOINT_RETURN", at })}
          onBeginSetup={(role) =>
            dispatch({
              type: "START_SETUP",
              prefill: ROLE_TO_TYPE[role]
                ? { projectType: ROLE_TO_TYPE[role] }
                : null,
            })
          }
        />
      );

    case "history":
      return (
        <SessionHistory
          sessions={state.sessions}
          persistenceError={state.deletionPersistenceError}
          onBack={() => dispatch({ type: "GO", to: "home" })}
          onStartFromSession={(s) =>
            dispatch({
              type: "START_SETUP",
              swift: true,
              prefill: {
                projectId: s.setup.projectId,
                projectName: s.setup.projectName,
                projectType: s.setup.projectType,
                priority: s.setup.priority,
                nextPhysicalAction: s.nextPhysicalAction,
                expectedDistractions: s.setup.expectedDistractions,
                countermeasure: s.setup.countermeasure,
                halfBell: s.setup.halfBell,
              },
            })
          }
          onDeleteSession={deleteSession}
          onClearAll={clearSessions}
          onViewProjects={() => dispatch({ type: "GO", to: "projects" })}
        />
      );

    case "projects":
      return (
        <ProjectHistory
          sessions={state.sessions}
          continuity={state.continuity}
          persistenceError={state.deletionPersistenceError}
          initialProjectId={scrollFocusId}
          onBack={() => dispatch({ type: "GO", to: "home" })}
          onViewSessions={() => dispatch({ type: "GO", to: "history" })}
          onResumeProject={(session) =>
            dispatch({
              type: "START_SETUP",
              swift: true,
              prefill: {
                projectId: session.setup.projectId,
                projectName: session.setup.projectName,
                projectType: session.setup.projectType,
                priority: session.setup.priority,
                nextPhysicalAction:
                  state.continuity?.projectId === session.setup.projectId
                    ? state.continuity.nextPhysicalAction
                    : session.nextPhysicalAction,
                expectedDistractions: session.setup.expectedDistractions,
                countermeasure: session.setup.countermeasure,
                halfBell: session.setup.halfBell,
              },
            })
          }
          onEditProject={(projectId, edits) =>
            dispatch({ type: "EDIT_PROJECT", projectId, edits })
          }
          onDeleteProject={deleteProject}
          onSetLoopResolved={(sessionId, loopId, resolved) =>
            dispatch({
              type: "SET_OPEN_LOOP_RESOLVED",
              sessionId,
              loopId,
              resolved,
              now: Date.now(),
            })
          }
          onPromoteLoop={(sessionId, loopId) =>
            dispatch({
              type: "PROMOTE_OPEN_LOOP",
              sessionId,
              loopId,
              now: Date.now(),
            })
          }
        />
      );

    case "daily-closure":
      return (
        <DailyClosure
          sessions={state.sessions}
          onHome={() => dispatch({ type: "GO", to: "home" })}
        />
      );

    default:
      return home;
    }
  })();

  return (
    <>
      <ZenScene frozen={state.phase === "chamber"} />
      <HomeButton
        phase={state.phase}
        onHome={() => {
          // Going home discards the in-flight block; its ceremony drafts
          // must not outlive it and resurrect on the next boot.
          if (state.phase === "setup") clearSetupDraft();
          if (state.phase === "closure") clearClosureDraft();
          dispatch({ type: "GO_HOME" });
        }}
      />
      <SoundtrackToggle />
      <VoiceToggle />
      {screen}
    </>
  );
}
