

---

# 🗺️ The OpenVGAL Overhaul Roadmap (Master Version – Fully Reconciled)

## **Foundational Principle (Non-Negotiable Architecture Constraint)**

The system must be built so that **nothing implemented now conflicts with the eventual transition** to a fully hosted, multiplayer, browser-accessible platform.

The **Super-Grand-Ultimate Vision** is:

* A web-hosted system running on servers
* Accessible globally via browser
* A multiplayer, Minecraft-like universe of art galleries
* Users create and customize their own galleries
* Editors (creator/god mode) can modify environments live while online
* Viewers explore freely and interact via a Reddit-style voting system

However:
👉 **We are NOT building that system now.**

## **Immediate Development Focus (Strict Scope)**

* Local machine-driven backend
* Editor Mode as the primary development environment
* Viewer Mode exists conceptually but will be derived later by stripping Editor functionality into a controlled interface

---

# **Phase 1: Core Bugs & The Atrium (High Priority)**

### **Map Menu Critical Fix**

* Fix freeze when clicking “Main Hall” from map menu

  * Root cause: system attempts to load artworks where none exist
  * The Main Hall has **no valid artwork placement locations**, causing a deadlock at “loading artworks”
* Implement logic to bypass artwork loading for this space

### **Navigation Consistency Note**

* Entering the Main Hall via **“HALL” doorway from gallery rooms works correctly**
* The Main Hall is also the **default spawn point**

### **Map Menu Cleanup**

* Remove all stale legacy systems:

  * “Wall color” tile logic (deprecated recoloring system)
  * “Wall tint overlay” opacity slider
* These are obsolete due to improved material naming and direct scene access

### **Atrium Refactor**

* Identify the “Main Hall” in codebase
* Rename ALL references to: **Atrium**
* Standardize naming across:

  * Variables
  * Scene objects
  * Internal references

### **Atrium Architecture Updates**

* Increase wall height to match gallery doorway height
* Apply:

  * Retexturing
  * Lighting improvements

---

# **Phase 2: The Digital Workbench (Aesthetics & Placement)**

### **Doorway System**

* Improve textures across all doorways
* Normalize height and proportions globally

### **Frame Customization System (URGENT)**

* Replace current:

  * Grey, shapeless frames
* Introduce:

  * Multiple frame style presets
  * Expandable styling options
* Purpose:

  * Rapid aesthetic iteration
  * Artwork-specific framing optimization

### **Precision Artwork Placement System**

Replace current limited slider system with:

* **Selection-Based Placement Mode**

  * Selecting artwork triggers camera reposition
  * Camera locks ~12 feet from wall

* **Tracking Behavior**

  * Camera follows artwork dynamically during adjustments

* **Movement Controls**

  * Horizontal movement:

    * Must wrap seamlessly around corners (full room traversal)
  * Vertical movement:

    * Independent axis control

* Goal:

  * Professional-grade placement precision
  * Avoid “pick up and drop” paradigm

---

# **Phase 3: Locomotion & UI Systems**

### **Editor ↔ Viewer Toggle**

* Add toggle button:

  * Top-right corner of screen
  * Mirrors map menu styling (top-left)
* Allows switching between modes
* Initially:

  * Editor Mode is primary
  * Viewer Mode exists as restricted version

### **Movement System Overhaul**

Replace current “height pump” jump with:

* **Editor Mode**

  * Double-tap spacebar → enter flight mode (Minecraft-style)

* **Viewer Mode**

  * Single-tap spacebar → standard jump
  * No flight

* **Controls retained**

  * Shift = sprint + increased look speed
  * No crouch implemented

---

# **Phase 4: Atmosphere & 3D Systems (Medium Priority)**

### **Lighting Improvements**

* Replace uniform/backlit appearance
* Introduce:

  * Ceiling-based lighting sources
  * Optional spot lighting
* Goal:

  * Prevent glowing/pixel-flat artworks in dark rooms
  * Add depth realism

### **3D Objects: Statues & Plinths**

* Add upload system for 3D objects

* Placement system:

  * Ground-plane coordinates (X/Z)
  * Optional height control

* Plinth system:

  * Customizable bases for display

* Note:

  * Lower priority, but must integrate with placement architecture

---

# **Phase 5: Interaction Systems (Future – Non-Conflicting Design)**

### **Voting System (Core Feature)**

* Implement:

  * Green switch = Like
  * Red switch = Dislike

* Placement:

  * At gallery entrances (near doors)
  * On each individual artwork

### **Viewer Control Features**

* Switch visibility:

  * Toggleable via viewer hotbar

* Social visibility:

  * Viewer chooses whether to:

    * See global voting results
    * Or hide them

* Post-vote:

  * Display aggregate results screen

---

# **Phase 6: Map Evolution (Future)**

### **Procedural Map System**

* Replace static list UI with:

  * Real spatial floor plan

* Map must:

  * Reflect actual room dimensions
  * Represent true gallery layout

* Visual fidelity:

  * Room colors on map match real wall colors

### **Fast Travel Rules**

* Editor Mode:

  * Fast travel enabled (current behavior)

* Viewer Mode:

  * Fast travel disabled

---

# **Phase 7: Platform Expansion (End-State)**

### **Hosting & Access**

* Deploy to:

  * Web servers
  * Gaming-accessible platform

* Allow:

  * Global user access
  * Drop-in exploration

### **Multiplayer Behavior**

* Live shared environment

* Editors can:

  * Modify galleries in real time

* Viewers:

  * Freely explore at any time

---

# **Phase 8: Communication System (Low Priority)**

### **Chat System**

* Minecraft-style chat interface
* Deferred implementation

---

# **Phase 9: Structural Editing (Long-Term)**

### **Advanced Architecture Tools**

* Modify:

  * Room sizes
  * Room dimensions
  * Internal walls

* Full building reconfiguration

---

# **Ultimate System Purpose (Guiding Intent)**

This system is designed to:

* Allow users to:

  * Upload 2D and 3D artworks
  * Arrange personal gallery spaces

* Serve as:

  * A planning tool for real-world galleries
  * A sandbox for spatial experimentation
  * A showcase environment for:

    * AI-generated 3D content
    * Trade show designs

* Critical constraint:

  * Must be usable **without coding knowledge**

* Explicitly:

  * **NOT a replacement for real galleries**
  * A tool to enhance and prototype them

---

# 🚀 Execution Starting Point

Begin with **Phase 1**:

* Map crash fix
* Removal of stale systems
* Atrium refactor and scaling

These unblock all downstream systems.

---
