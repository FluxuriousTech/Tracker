import { createContext, useContext, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { driver } from "driver.js";
import "driver.js/dist/driver.css";
import { useAuth } from "./AuthContext.jsx";

const TutorialContext = createContext(null);

// Each step carries the page it lives on so the tour can navigate there first.
function buildSteps(isAdmin, name) {
  const first = name?.split(" ")[0] || "there";

  const intro = {
    page: "/",
    popover: {
      title: `Welcome, ${first} 👋`,
      description: "This is your Fluxurious Portal. Let's take a quick spin around — I'll walk you through each section.",
    },
  };
  const tutorialStep = {
    popover: {
      title: "Replay anytime",
      description: "Click this Tutorial button in the top bar to run this tour again whenever you like.",
      side: "bottom", align: "end",
    },
    element: '[data-tour="nav-tutorial"]',
  };
  const outro = {
    popover: {
      title: "You're all set 🚀",
      description: "That's the whole portal. Go make it yours!",
    },
  };

  const admin = [
    intro,
    { page: "/", element: '[data-tour="nav-board"]', popover: { title: "📋 The Board", description: "Your command center — every task across the team, organised by stage.", side: "bottom", align: "start" } },
    { page: "/", element: '[data-tour="new-task"]', popover: { title: "Create & assign", description: "Add a task and assign it to anyone. New tasks drop into To Do and get an ID like FTX-001.", side: "bottom", align: "end" } },
    { page: "/", element: '[data-tour="columns"]', popover: { title: "Drag & approve", description: "Drag cards across the stages. When your team requests a move, Approve / Reject appears right on the card.", side: "top", align: "center" } },
    { page: "/", element: '[data-tour="filter"]', popover: { title: "Filter by person", description: "Narrow the board to a single employee's workload.", side: "bottom", align: "start" } },
    { page: "/calendar", element: '[data-tour="cal-wrap"]', popover: { title: "📅 Daily work logs", description: "This calendar shows what was done each day.", side: "top", align: "center" } },
    { page: "/calendar", element: '[data-tour="cal-user"]', popover: { title: "Check anyone's log", description: "Pick any employee here to review their month of updates.", side: "bottom", align: "end" } },
    { page: "/leaves", element: '[data-tour="leave-filter"]', popover: { title: "🏖️ Leave requests", description: "Every request lands here. Filter by status and Approve / Reject the pending ones.", side: "bottom", align: "start" } },
    { page: "/teams", element: '[data-tour="add-team"]', popover: { title: "👥 Build teams", description: "Create teams and give them a colour.", side: "bottom", align: "start" } },
    { page: "/teams", element: '[data-tour="add-emp"]', popover: { title: "Add your people", description: "Add employees, set their role, and drag their cards between teams. Each person only sees their own team's work.", side: "bottom", align: "end" } },
    { ...tutorialStep, page: "/teams" },
    { ...outro, page: "/teams" },
  ];

  const employee = [
    intro,
    { page: "/", element: '[data-tour="nav-board"]', popover: { title: "📋 Your team's board", description: "You'll see your whole team's tasks. Your own cards are highlighted; teammates' are view-only.", side: "bottom", align: "start" } },
    { page: "/", element: '[data-tour="columns"]', popover: { title: "Update your progress", description: "Drag your own card to a new column to request a status change — it's sent to the admin for approval.", side: "top", align: "center" } },
    { page: "/", element: '[data-tour="filter"]', popover: { title: "Filter the board", description: "Narrow it down to a specific teammate.", side: "bottom", align: "start" } },
    { page: "/calendar", element: '[data-tour="cal-wrap"]', popover: { title: "📅 Log your day", description: "Click any day and write what you worked on. Takes 20 seconds and keeps everyone in the loop.", side: "top", align: "center" } },
    { page: "/leaves", element: '[data-tour="leave-apply"]', popover: { title: "🏖️ Apply for leave", description: "Request time off here and track whether it's pending, approved or rejected.", side: "bottom", align: "end" } },
    { ...tutorialStep, page: "/leaves" },
    { ...outro, page: "/leaves" },
  ];

  return isAdmin ? admin : employee;
}

export function TutorialProvider({ children }) {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const seenKey = user ? `flux_tour_seen_${user._id}` : null;
  const busyRef = useRef(false);

  function run() {
    if (!user) return;
    const defs = buildSteps(isAdmin, user.name);

    navigate(defs[0].page || "/");

    setTimeout(() => {
      const driverObj = driver({
        showProgress: true,
        allowClose: true,
        overlayOpacity: 0.6,
        stagePadding: 6,
        stageRadius: 10,
        nextBtnText: "Next →",
        prevBtnText: "← Back",
        doneBtnText: "Done 🚀",
        progressText: "{{current}} of {{total}}",
        popoverClass: "flux-tour",
        steps: defs.map((d) => ({ element: d.element, popover: d.popover })),
        onNextClick: () => {
          const i = driverObj.getActiveIndex();
          if (i >= defs.length - 1) { driverObj.destroy(); return; }
          goTo(driverObj, defs, i, i + 1);
        },
        onPrevClick: () => {
          const i = driverObj.getActiveIndex();
          if (i <= 0) return;
          goTo(driverObj, defs, i, i - 1);
        },
        onDestroyed: () => {
          if (seenKey) localStorage.setItem(seenKey, "1");
        },
      });
      driverObj.drive();
    }, 350);
  }

  // Navigate between pages when the next/prev step lives elsewhere
  function goTo(driverObj, defs, from, to) {
    if (busyRef.current) return;
    const samePage = (defs[to].page || defs[from].page) === (defs[from].page || defs[to].page);
    const move = () => (to > from ? driverObj.moveNext() : driverObj.movePrevious());
    if (samePage) { move(); return; }
    busyRef.current = true;
    navigate(defs[to].page);
    setTimeout(() => { move(); busyRef.current = false; }, 420);
  }

  // Auto-launch (mandatory) the first time a user signs in
  useEffect(() => {
    if (user && seenKey && !localStorage.getItem(seenKey)) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?._id]);

  return (
    <TutorialContext.Provider value={{ start: run }}>
      {children}
    </TutorialContext.Provider>
  );
}

export const useTutorial = () => useContext(TutorialContext);
