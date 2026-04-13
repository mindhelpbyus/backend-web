interface TimeSlot {
    startTime: string;
    endTime: string;
  }
  
  const appointments = [
    {
      startTime: new Date('2026-04-12T12:00:00.000Z'),
      endTime: new Date('2026-04-12T13:00:00.000Z'),
    }
  ];
  
  const slots: TimeSlot[] = [
    { startTime: '2026-04-12T11:00:00.000Z', endTime: '2026-04-12T11:30:00.000Z'},
    { startTime: '2026-04-12T11:30:00.000Z', endTime: '2026-04-12T12:00:00.000Z'},
    { startTime: '2026-04-12T12:00:00.000Z', endTime: '2026-04-12T12:30:00.000Z'},
    { startTime: '2026-04-12T12:30:00.000Z', endTime: '2026-04-12T13:00:00.000Z'},
    { startTime: '2026-04-12T13:00:00.000Z', endTime: '2026-04-12T13:30:00.000Z'},
    { startTime: '2026-04-12T13:30:00.000Z', endTime: '2026-04-12T14:00:00.000Z'}
  ];
  
  const availableSlots = slots.filter((slot) => {
    const slotStart = new Date(slot.startTime);
    const slotEnd = new Date(slot.endTime);
  
    return !appointments.some((apt) => {
      const blockedStart = new Date(apt.startTime);
      blockedStart.setMinutes(blockedStart.getMinutes() - 60);
  
      const blockedEnd = new Date(apt.endTime);
      blockedEnd.setMinutes(blockedEnd.getMinutes() + 30);
  
      return slotStart < blockedEnd && slotEnd > blockedStart;
    });
  });
  
  console.log("Available Slots:");
  availableSlots.forEach(s => console.log(s.startTime, '-', s.endTime));
