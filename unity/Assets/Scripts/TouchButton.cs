using UnityEngine;
using UnityEngine.EventSystems;

/// <summary>Hold to draw Gandiva; drag while holding to aim; let go to loose.</summary>
public class TouchButton : MonoBehaviour, IPointerDownHandler, IPointerUpHandler, IDragHandler
{
    public void OnPointerDown(PointerEventData e) { GameInput.TouchUsed = true; GameInput.TouchDraw = true; }
    public void OnPointerUp(PointerEventData e) => GameInput.TouchDraw = false;
    public void OnDrag(PointerEventData e) => GameInput.TouchLook += e.delta * (540f / Mathf.Max(1, Screen.height));
}
