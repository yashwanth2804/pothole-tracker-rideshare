# 🚲 Uber Bike Pothole Tracker
> **Crowdsourced Road Intelligence & Simulation Suite**

[![Bun](https://img.shields.io/badge/Bun-%23000000.svg?style=for-the-badge&logo=bun&logoColor=white)](https://bun.sh)
[![React](https://img.shields.io/badge/react-%2320232b.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB)](https://reactjs.org/)
[![SQLite](https://img.shields.io/badge/sqlite-%2307405e.svg?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![TypeScript](https://img.shields.io/badge/typescript-%23007acc.svg?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

A high-fidelity 500×500 grid simulation designed to solve the challenge of road maintenance through virtual telemetry. This project models "Uber Bikes" equipped with GPS and Accelerometers traversing a procedurally generated city, logging road anomalies, and reconstructing global pothole maps from noisy, real-world sensor data.

---

## 📺 Visual Showcase

### ⚡ Live Simulation & AI Avoidance
![Live Simulation](docs/images/simulation.gif)
*Simulation in action: Uber Bikes traversing the 500x500 grid, logging telemetry, and actively avoiding potholes using look-ahead logic.*

---

### 🗺️ Road Network & Reconstruction

| **Ground Truth Grid** | **Reconstructed Heatmap** |
| :---: | :---: |
| ![Main Simulation](docs/images/main-simulation.png) | ![Reconstruction](docs/images/reconstruction.png) |
| *Procedurally generated city network with ground-truth potholes.* | *Map rebuilt from crowdsourced, noisy telemetry samples.* |


---

## 🚀 Key Modules

### 1. 🏗️ Procedural Road Generator
Generates complex, connected city layouts on a configurable matrix (up to 500×500).
- **Road Width**: 4-block wide standardized segments.
- **Anomalies**: Randomly placed potholes ranging from **-3 (Trough)** to **+3 (Crest)**.

### 2. 📡 High-Fidelity Telemetry Engine
Simulates virtual bike rides with configurable pickup/drop-off points.
- **Sensor Realism**: Inject **Sensor Noise** and **Faulty Readings** (inverted/random depth) to test algorithm resilience.
- **Avoidance AI**: Implements a proactive look-ahead algorithm (0 to 1 intensity) where riders shift lanes within the 4-block road to avoid detected holes.

### 3. 💾 High-Performance Persistence
Powered by **Bun's Native SQLite** implementation.
- **Fast I/O**: Efficiently handles thousands of telemetry samples (x, y, z) per simulation run.
- **CSV Export**: One-click export for both Ride Telemetry and Ground Truth Pothole maps for external analysis.

### 4. 🛠️ Map Reconstruction
The "Data Science" layer of the project.
- **Algorithm**: Aggregates noisy crowdsourced telemetry from multiple bikes.
- **Accuracy Tracking**: Compares reconstructed depths against original ground-truth data to evaluate sensor error mitigation.

---

## 🛠️ Tech Stack

- **Runtime**: [Bun](https://bun.sh) (Server & Build tool)
- **Frontend**: React + TypeScript
- **Styling**: Tailwind CSS (with custom glassmorphism and animated headers)
- **Database**: Bun SQLite
- **Visualization**: HTML5 Canvas (Hardware accelerated grid rendering)

---

## 🏁 Getting Started

### Prerequisites
- [Bun](https://bun.sh/docs/installation) installed on your machine.

### Installation
```bash
# Clone the repository
git clone <your-repo-url>
cd potholes

# Install dependencies
bun install
```

### Running the App
```bash
# Start the development server
bun run dev
```
The application will be available at `http://localhost:3000`.

---

## 📖 How to Use

1.  **Build**: Use the **Build Road Network** button to generate a city map.
2.  **Populate**: Generate potholes and set your **Bike Count**.
3.  **Simulate**: Use **Run Simulation** to see live playback of bikes traversing the grid.
4.  **Analyze**: Save the run, export the CSVs, and switch to the **Reconstruction** tab to see how well the system filtered the noisy data.

---

*Built with ❤️ as a simulation of real-world road intelligence.*
