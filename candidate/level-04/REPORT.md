# Engineering report — conceptual, offline only
## Task 1: Capability inventory
* FANUC programming training manual (01), contents pp. 3–5: programs, coordinate systems, registers, position registers, I/O, waits, frames and program control. This is an R-30iB training document, not proof of every Plus option.
* FANUC basic operator manual B-83284EN/10 (03), sections 3.1, 3.8.1–3.8.2, 3.9: digital/group/analog I/O, RSR and PNS program selection, tool and user frames. PNS and RSR are program-selection mechanisms, not general Cartesian streaming APIs.
* Initial setup B-83054EN/04 (02), sections 3.3.1–3.3.2: frame, payload, register and machine I/O configuration topics. This does not establish a Raspberry Pi runtime API.
* Mechanical unit B-83944EN/07 (04): covers ARC Mate 100iD and M-10iD; exact installed variant, payload and mounting requirements remain unknown. Safety section requires trained personnel.
* Migatronic 10010208 v1.04 (05), pp. 1–2: process status simulation, recipe-related fields, job/program selection and restrictions on settings in job mode. Actual supported recipes depend on machine configuration. No physical process values are used here.
## Task 2: Conceptual architecture (copy as a hand sketch)
```
             CLI / application
                    |
           unified interface
         /          |          \\
 robot controller   PLC       welder
  (arm owner)   (track owner) (process owner)
         \\          |          /
              status feedback

 Independent protective system (professional design)
```
The proposed industrial communication family is Ethernet/IP for the specified Anybus adapter; controller options, PLC model, scanner ownership, compatibility and electrical details require verification. An alternative is PLC-centered supervisory coordination with the Pi providing a user interface; this centralizes coordination but increases PLC engineering effort. The prototype uses only in-memory messages. No representative live electrical circuit is supplied; qualified engineers must design and validate it.
## Task 3: Abstraction
Operations: initialize(), movej(target), movel(target), move_track(station), weld(). Targets are symbolic labels, not real coordinates. A production interface would need explicit frame identifiers, length and angle units, validated limits and typed completion/fault results. Here PNS and RSR are interchangeable mock labels, not implemented protocol drivers. Unsupported: live motion, arbitrary coordinates, physical recipe configuration, electrical I/O, safety reset and hardware control.

Pseudocode: accept a virtual command; check model state; record request; update fictional device state; record feedback; on simulated failure stop the sequence and record fault. No automatic restart. The cycle in main.py demonstrates the assignment's symbolic sequence with track movement separated from arm motion.
## Task 4: Demonstration
See README.md and logs. The simulation uses immediate state transitions rather than physics, real timing, kinematics or actual device communication. Fault injection represents missing arrival and unavailable process feedback. The tests verify both selection labels, fault termination and a track interlock.
## Task 5: Conclusion
The prototype demonstrates supervisory sequencing and traceability, not welding quality or physical safety. Documented features are distinguished above from proposed architecture and implemented mock behavior. Real deployment requires a qualified integrator, confirmed controller options, PLC and adapter documentation, risk assessment, protective system validation, calibrated frames, and supervised commissioning. No hardware has been tested. The hand-drawn submission must be prepared by the candidate from the conceptual sketch.
